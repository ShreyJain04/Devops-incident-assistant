const { Kafka } = require('kafkajs');
const mongoose  = require('mongoose');
const express   = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'incident-manager',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const MONGO_URI = process.env.MONGO_URI ||
  'mongodb://admin:password123@localhost:27017/incident_db?authSource=admin';

// --- Incident Schema ---
const incidentSchema = new mongoose.Schema({
  title:            { type: String, required: true },
  service:          { type: String, required: true, index: true },
  severity:         { type: String, enum: ['warning', 'critical'], index: true },
  status:           { type: String, enum: ['open', 'resolved'], default: 'open', index: true },
  anomalies:        [Object],
  affectedServices: [String],
  aiDiagnosis:      Object,
  startTime:        { type: Date, default: Date.now, index: true },
  resolvedTime:     Date,
  duration:         Number  // ms
});

const Incident = mongoose.model('Incident', incidentSchema);

// Track open incidents per service to avoid duplicates
const openIncidents = {};

const getOrCreateIncident = async (anomaly) => {
  const key = `${anomaly.service}-${anomaly.severity}`;

  // If open incident exists for this service+severity, update it
  if (openIncidents[key]) {
    const incident = await Incident.findById(openIncidents[key]);
    if (incident && incident.status === 'open') {
      incident.anomalies.push(anomaly);
      // Escalate severity if needed
      if (anomaly.severity === 'critical') incident.severity = 'critical';
      await incident.save();
      return { incident, isNew: false };
    }
  }

  // Create new incident
  const incident = new Incident({
    title:            `${anomaly.service} ${anomaly.metric} ${anomaly.severity} alert`,
    service:          anomaly.service,
    severity:         anomaly.severity,
    status:           'open',
    anomalies:        [anomaly],
    affectedServices: [anomaly.service],
    startTime:        new Date(anomaly.timestamp)
  });

  await incident.save();
  openIncidents[key] = incident._id;
  return { incident, isNew: true };
};

// --- API Routes ---
app.get('/incidents', async (req, res) => {
  try {
    const { status, severity, service, limit = 50, page = 1 } = req.query;
    const filter = {};
    if (status)   filter.status   = status;
    if (severity) filter.severity = severity;
    if (service)  filter.service  = service;

    const incidents = await Incident.find(filter)
      .sort({ startTime: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Incident.countDocuments(filter);
    res.json({ incidents, total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/incidents/:id', async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ error: 'Not found' });
    res.json({ incident });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/incidents/:id/resolve', async (req, res) => {
  try {
    const incident = await Incident.findById(req.params.id);
    if (!incident) return res.status(404).json({ error: 'Not found' });

    incident.status       = 'resolved';
    incident.resolvedTime = new Date();
    incident.duration     = incident.resolvedTime - incident.startTime;
    await incident.save();

    // Clear from open tracker
    const key = `${incident.service}-${incident.severity}`;
    delete openIncidents[key];

    res.json({ success: true, incident });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Analytics endpoint
app.get('/analytics', async (req, res) => {
  try {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [byService, bySeverity, recentCount, avgDuration] = await Promise.all([
      Incident.aggregate([
        { $match: { startTime: { $gte: sevenDaysAgo } } },
        { $group: { _id: '$service', count: { $sum: 1 } } }
      ]),
      Incident.aggregate([
        { $match: { startTime: { $gte: sevenDaysAgo } } },
        { $group: { _id: '$severity', count: { $sum: 1 } } }
      ]),
      Incident.countDocuments({ startTime: { $gte: sevenDaysAgo } }),
      Incident.aggregate([
        { $match: { status: 'resolved', duration: { $exists: true } } },
        { $group: { _id: null, avgDuration: { $avg: '$duration' } } }
      ])
    ]);

    res.json({
      byService,
      bySeverity,
      recentCount,
      avgResolutionTime: avgDuration[0]?.avgDuration || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ service: 'incident-manager', status: 'running' });
});

const run = async () => {
  await mongoose.connect(MONGO_URI);
  console.log('Incident manager connected to MongoDB');

  const consumer = kafka.consumer({ groupId: 'incident-manager-group' });
  const producer  = kafka.producer();

  await consumer.connect();
  await producer.connect();
  await consumer.subscribe({ topic: 'anomaly-events', fromBeginning: false });

  console.log('Incident manager running, watching anomaly-events...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const anomaly = JSON.parse(message.value.toString());
        const { incident, isNew } = await getOrCreateIncident(anomaly);

        if (isNew) {
          console.log(`NEW INCIDENT: [${incident.severity.toUpperCase()}] ${incident.title}`);

          // Publish to incident-events for LLM diagnosis + notifications
          await producer.send({
            topic:    'incident-events',
            messages: [{
              value: JSON.stringify({
                incidentId:       incident._id,
                title:            incident.title,
                service:          incident.service,
                severity:         incident.severity,
                anomalies:        incident.anomalies,
                affectedServices: incident.affectedServices,
                timestamp:        Date.now()
              })
            }]
          });
        } else {
          console.log(`UPDATED INCIDENT: ${incident._id} - added anomaly`);
        }
      } catch (err) {
        console.error('Incident processing error:', err.message);
      }
    }
  });
};

run().catch(console.error);
app.listen(4003, () => console.log('Incident manager API running on port 4003'));