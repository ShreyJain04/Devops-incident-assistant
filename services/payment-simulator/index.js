const { Kafka } = require('kafkajs');
const { randomUUID: uuidv4 } = require('crypto');
const express = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'payment-simulator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const producer = kafka.producer();

// --- Scenarios ---
const scenarios = {
  normal: {
    errorRate: 0.02,
    latencyMin: 80,
    latencyMax: 150,
    errorMessages: ['Validation failed: invalid card format'],
    infoMessages: [
      'Transaction processed successfully',
      'Payment authorized for order',
      'Refund processed successfully',
      'Card tokenization successful'
    ]
  },
  degraded: {
    errorRate: 0.40,
    latencyMin: 600,
    latencyMax: 1200,
    errorMessages: [
      'DB connection slow: latency 800ms',
      'Payment gateway timeout: retrying',
      'Transaction failed: upstream timeout',
      'DB pool exhausted: waiting for connection'
    ],
    infoMessages: [
      'Transaction processed (slow)',
      'Payment authorized with retry'
    ]
  },
  outage: {
    errorRate: 0.85,
    latencyMin: 2500,
    latencyMax: 4500,
    errorMessages: [
      'DB connection timeout after 3000ms',
      'Transaction failed: DB unreachable',
      'Payment service unavailable',
      'Connection pool exhausted: max 10 reached',
      'Fatal: cannot connect to primary DB node'
    ],
    infoMessages: ['Transaction processed (degraded fallback)']
  }
};

let currentScenario = 'normal';

// --- Scenario control API ---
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
  res.json({ service: 'payment-simulator', scenario: currentScenario, status: 'running' });
});

// --- Log + metrics producer ---
const run = async () => {
  await producer.connect();
  console.log('Payment simulator connected to Kafka');

  // Publish logs every 2 seconds
  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const isError = Math.random() < scenario.errorRate;
    const latency = Math.floor(
      scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
    );

    const messages = isError ? scenario.errorMessages : scenario.infoMessages;
    const message = messages[Math.floor(Math.random() * messages.length)];

    const log = {
      service: 'payment-service',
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

  // Publish aggregated metrics every 10 seconds
  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const metrics = {
      service: 'payment-service',
      errorRate: scenario.errorRate + (Math.random() * 0.05 - 0.025),
      latencyAvg: Math.floor(
        scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
      ),
      requestCount: Math.floor(Math.random() * 50) + 10,
      timestamp: Date.now(),
      scenario: currentScenario
    };

    await producer.send({
      topic: 'metrics-stream',
      messages: [{ value: JSON.stringify(metrics) }]
    });

    console.log(`[${currentScenario}] Metrics published: errorRate=${(metrics.errorRate * 100).toFixed(1)}% latency=${metrics.latencyAvg}ms`);
  }, 10000);
};

run().catch(console.error);
app.listen(3001, () => console.log('Payment simulator control API on port 3001'));