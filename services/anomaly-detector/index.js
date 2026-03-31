const { Kafka } = require('kafkajs');
const mongoose  = require('mongoose');
const express   = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'anomaly-detector',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const MONGO_URI = process.env.MONGO_URI ||
  'mongodb://admin:password123@localhost:27017/incident_db?authSource=admin';

// --- Alert Rule Schema ---
const ruleSchema = new mongoose.Schema({
  service:   { type: String, required: true },
  metric:    { type: String, required: true },  // errorRate | latencyAvg
  threshold: { type: Number, required: true },
  duration:  { type: Number, required: true },  // ms window to sustain breach
  severity:  { type: String, enum: ['warning', 'critical'], default: 'warning' },
  enabled:   { type: Boolean, default: true }
});

const Rule = mongoose.model('Rule', ruleSchema);

// Default rules inserted on first run
const defaultRules = [
  { service: 'payment-service',   metric: 'errorRate',  threshold: 0.10, duration: 30000, severity: 'warning'  },
  { service: 'payment-service',   metric: 'errorRate',  threshold: 0.50, duration: 15000, severity: 'critical' },
  { service: 'payment-service',   metric: 'latencyAvg', threshold: 500,  duration: 20000, severity: 'warning'  },
  { service: 'auth-service',      metric: 'errorRate',  threshold: 0.10, duration: 30000, severity: 'warning'  },
  { service: 'auth-service',      metric: 'errorRate',  threshold: 0.50, duration: 15000, severity: 'critical' },
  { service: 'order-service',     metric: 'errorRate',  threshold: 0.10, duration: 30000, severity: 'warning'  },
  { service: 'order-service',     metric: 'latencyAvg', threshold: 800,  duration: 20000, severity: 'warning'  },
  { service: 'inventory-service', metric: 'errorRate',  threshold: 0.10, duration: 30000, severity: 'warning'  },
];

// In-memory tracker: service -> metric -> { value, breachStart }
const breachTracker = {};

const checkBreach = (service, metric, value, rules) => {
  const matchingRules = rules.filter(
    r => r.enabled &&
    (r.service === service || r.service === '*') &&
    r.metric === metric
  );

  const now = Date.now();
  if (!breachTracker[service])         breachTracker[service]         = {};
  if (!breachTracker[service][metric]) breachTracker[service][metric] = {};

  const anomalies = [];

  for (const rule of matchingRules) {
    const key     = `${rule.severity}`;
    const tracker = breachTracker[service][metric];

    const isBreaching = metric === 'errorRate'
      ? value >= rule.threshold
      : value >= rule.threshold;

    if (isBreaching) {
      if (!tracker[key]) {
        tracker[key] = now; // Start tracking breach time
      } else if (now - tracker[key] >= rule.duration) {
        // Breach sustained long enough — fire anomaly
        anomalies.push({
          service,
          metric,
          value,
          threshold: rule.threshold,
          severity:  rule.severity,
          duration:  rule.duration,
          timestamp: now
        });
        // Reset so it doesn't keep firing every message
        tracker[key] = now - (rule.duration / 2);
      }
    } else {
      // Clear breach tracker when value recovers
      if (tracker[key]) delete tracker[key];
    }
  }
  return anomalies;
};

// Rules CRUD API
app.get('/rules', async (req, res) => {
  const rules = await Rule.find();
  res.json({ rules });
});

app.post('/rules', async (req, res) => {
  try {
    const rule = new Rule(req.body);
    await rule.save();
    res.json({ success: true, rule });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/rules/:id', async (req, res) => {
  try {
    const rule = await Rule.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, rule });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/rules/:id', async (req, res) => {
  await Rule.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

app.get('/health', (req, res) => {
  res.json({ service: 'anomaly-detector', status: 'running' });
});

const run = async () => {
  await mongoose.connect(MONGO_URI);
  console.log('Anomaly detector connected to MongoDB');

  // Seed default rules if none exist
  const count = await Rule.countDocuments();
  if (count === 0) {
    await Rule.insertMany(defaultRules);
    console.log('Default alert rules seeded');
  }

  const consumer = kafka.consumer({ groupId: 'anomaly-detector-group' });
  const producer  = kafka.producer();

  await consumer.connect();
  await producer.connect();
  await consumer.subscribe({ topic: 'metrics-stream', fromBeginning: false });

  console.log('Anomaly detector running, watching metrics-stream...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const data  = JSON.parse(message.value.toString());
        const rules = await Rule.find({ enabled: true });

        // Check errorRate
        const errorAnomalies = checkBreach(
          data.service, 'errorRate', data.errorRate, rules
        );
        // Check latencyAvg
        const latencyAnomalies = checkBreach(
          data.service, 'latencyAvg', data.latencyAvg, rules
        );

        const allAnomalies = [...errorAnomalies, ...latencyAnomalies];

        for (const anomaly of allAnomalies) {
          console.log(`ANOMALY DETECTED: ${anomaly.service} - ${anomaly.metric} = ${anomaly.value} (${anomaly.severity})`);
          await producer.send({
            topic:    'anomaly-events',
            messages: [{ value: JSON.stringify(anomaly) }]
          });
        }
      } catch (err) {
        console.error('Anomaly detection error:', err.message);
      }
    }
  });
};

run().catch(console.error);
app.listen(4002, () => console.log('Anomaly detector API running on port 4002'));