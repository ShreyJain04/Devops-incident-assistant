const { Kafka } = require('kafkajs');
const mongoose = require('mongoose');
const express = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'log-ingestion-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const MONGO_URI = process.env.MONGO_URI || 'mongodb://admin:password123@localhost:27017/incident_db?authSource=admin';

// --- Mongoose Schemas ---
const logSchema = new mongoose.Schema({
  service:   { type: String, required: true, index: true },
  level:     { type: String, required: true, index: true },
  message:   { type: String, required: true },
  latency:   Number,
  traceId:   String,
  timestamp: { type: Date, index: true },
  scenario:  String
});
logSchema.index({ message: 'text' });
logSchema.index({ service: 1, level: 1, timestamp: -1 });

const metricsSchema = new mongoose.Schema({
  service:      { type: String, required: true, index: true },
  errorRate:    Number,
  latencyAvg:   Number,
  requestCount: Number,
  timestamp:    { type: Date, index: true },
  scenario:     String
});

const Log     = mongoose.model('Log', logSchema);
const Metrics = mongoose.model('Metrics', metricsSchema);

// --- Health endpoint ---
app.get('/health', (req, res) => {
  res.json({ service: 'log-ingestion-service', status: 'running' });
});

// --- Log search endpoint ---
app.get('/logs', async (req, res) => {
  try {
    const { service, level, search, limit = 100, page = 1 } = req.query;
    const filter = {};
    if (service) filter.service = service;
    if (level)   filter.level   = level;
    if (search)  filter.$text   = { $search: search };

    const logs = await Log.find(filter)
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit));

    const total = await Log.countDocuments(filter);
    res.json({ logs, total, page: parseInt(page) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Metrics endpoint ---
app.get('/metrics', async (req, res) => {
  try {
    const { service, since } = req.query;
    const filter = {};
    if (service) filter.service = service;
    if (since)   filter.timestamp = { $gte: new Date(parseInt(since)) };

    const metrics = await Metrics.find(filter)
      .sort({ timestamp: -1 })
      .limit(200);
    res.json({ metrics });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- Latest metrics per service ---
app.get('/metrics/latest', async (req, res) => {
  try {
    const services = ['payment-service', 'auth-service', 'order-service', 'inventory-service'];
    const latest = await Promise.all(
      services.map(s =>
        Metrics.findOne({ service: s }).sort({ timestamp: -1 })
      )
    );
    res.json({ metrics: latest.filter(Boolean) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const run = async () => {
  // Connect to MongoDB
  await mongoose.connect(MONGO_URI);
  console.log('Log ingestion service connected to MongoDB');

  const consumer = kafka.consumer({ groupId: 'log-ingestion-group' });
  await consumer.connect();

  await consumer.subscribe({ topic: 'raw-logs',       fromBeginning: false });
  await consumer.subscribe({ topic: 'metrics-stream', fromBeginning: false });

  console.log('Log ingestion service connected to Kafka, consuming topics...');

  let logBuffer     = [];
  let metricsBuffer = [];
  const BATCH_SIZE  = 20;

  // Flush logs to MongoDB in batches for performance
  const flushLogs = async () => {
    if (logBuffer.length === 0) return;
    const batch = logBuffer.splice(0, logBuffer.length);
    try {
      await Log.insertMany(batch, { ordered: false });
      console.log(`Flushed ${batch.length} logs to MongoDB`);
    } catch (err) {
      console.error('Log flush error:', err.message);
    }
  };

  const flushMetrics = async () => {
    if (metricsBuffer.length === 0) return;
    const batch = metricsBuffer.splice(0, metricsBuffer.length);
    try {
      await Metrics.insertMany(batch, { ordered: false });
    } catch (err) {
      console.error('Metrics flush error:', err.message);
    }
  };

  // Flush every 5 seconds
  setInterval(flushLogs,    5000);
  setInterval(flushMetrics, 5000);

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      try {
        const data = JSON.parse(message.value.toString());

        if (topic === 'raw-logs') {
          logBuffer.push({
            service:   data.service,
            level:     data.level,
            message:   data.message,
            latency:   data.latency,
            traceId:   data.traceId,
            timestamp: new Date(data.timestamp),
            scenario:  data.scenario
          });
          if (logBuffer.length >= BATCH_SIZE) await flushLogs();

        } else if (topic === 'metrics-stream') {
          metricsBuffer.push({
            service:      data.service,
            errorRate:    data.errorRate,
            latencyAvg:   data.latencyAvg,
            requestCount: data.requestCount,
            timestamp:    new Date(data.timestamp),
            scenario:     data.scenario
          });
          if (metricsBuffer.length >= BATCH_SIZE) await flushMetrics();
        }
      } catch (err) {
        console.error('Message processing error:', err.message);
      }
    }
  });
};

run().catch(console.error);
app.listen(4001, () => console.log('Log ingestion service API running on port 4001'));