const { Kafka } = require('kafkajs');
const { randomUUID: uuidv4 } = require('crypto');
const express = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'inventory-simulator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const producer = kafka.producer();

const scenarios = {
  normal: {
    errorRate: 0.01,
    latencyMin: 50,
    latencyMax: 120,
    errorMessages: [
      'Stock sync minor discrepancy detected',
      'SKU count mismatch: auto-corrected'
    ],
    infoMessages: [
      'Inventory synced with warehouse',
      'Stock levels updated',
      'Low stock alert sent for SKU-4821',
      'Restock order placed',
      'Inventory audit completed'
    ]
  },
  degraded: {
    errorRate: 0.20,
    latencyMin: 400,
    latencyMax: 900,
    errorMessages: [
      'Warehouse API timeout after 500ms',
      'Stock sync delayed: retrying',
      'Memory usage high: 78%',
      'Inventory cache stale: refresh failed'
    ],
    infoMessages: [
      'Inventory synced (slow)',
      'Stock updated from cache',
      'Partial sync completed'
    ]
  },
  outage: {
    errorRate: 0.75,
    latencyMin: 1500,
    latencyMax: 3500,
    errorMessages: [
      'Warehouse API unreachable',
      'Memory leak detected: usage 95%',
      'Inventory DB connection lost',
      'Stock sync failed: all retries exhausted',
      'Fatal: inventory service degraded'
    ],
    infoMessages: [
      'Using cached inventory (stale)'
    ]
  }
};

let currentScenario = 'normal';

app.post('/scenario', (req, res) => {
  const { scenario } = req.body;
  if (!scenarios[scenario]) {
    return res.status(400).json({ error: 'Invalid scenario. Use: normal, degraded, outage' });
  }
  currentScenario = scenario;
  console.log(`Scenario switched to: ${scenario}`);
  res.json({ success: true, scenario });
});

app.get('/health', (req, res) => {
  res.json({ service: 'inventory-service', scenario: currentScenario, status: 'running' });
});

const run = async () => {
  await producer.connect();
  console.log('Inventory simulator connected to Kafka');

  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const isError = Math.random() < scenario.errorRate;
    const latency = Math.floor(
      scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
    );
    const messages = isError ? scenario.errorMessages : scenario.infoMessages;
    const message = messages[Math.floor(Math.random() * messages.length)];

    const log = {
      service: 'inventory-service',
      level: isError ? 'ERROR' : 'INFO',
      message,
      latency,
      traceId: uuidv4(),
      timestamp: Date.now(),
      scenario: currentScenario
    };

    await producer.send({
      topic: 'raw-logs',
      messages: [{ value: JSON.stringify(log) }]
    });
  }, 2000);

  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const metrics = {
      service: 'inventory-service',
      errorRate: Math.min(1, scenario.errorRate + (Math.random() * 0.05 - 0.025)),
      latencyAvg: Math.floor(
        scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
      ),
      requestCount: Math.floor(Math.random() * 30) + 5,
      timestamp: Date.now(),
      scenario: currentScenario
    };

    await producer.send({
      topic: 'metrics-stream',
      messages: [{ value: JSON.stringify(metrics) }]
    });

    console.log(`[inventory][${currentScenario}] errorRate=${(metrics.errorRate * 100).toFixed(1)}% latency=${metrics.latencyAvg}ms`);
  }, 10000);
};

run().catch(console.error);
app.listen(3004, () => console.log('Inventory simulator control API running on port 3004'));