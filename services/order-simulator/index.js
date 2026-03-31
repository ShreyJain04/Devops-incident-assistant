const { Kafka } = require('kafkajs');
const { randomUUID: uuidv4 } = require('crypto');
const express = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'order-simulator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const producer = kafka.producer();

const scenarios = {
  normal: {
    errorRate: 0.02,
    latencyMin: 100,
    latencyMax: 200,
    errorMessages: [
      'Order validation failed: invalid SKU',
      'Duplicate order detected'
    ],
    infoMessages: [
      'Order created successfully',
      'Order status updated to dispatched',
      'Order dispatched to warehouse',
      'Payment confirmed for order',
      'Order delivered successfully'
    ]
  },
  degraded: {
    errorRate: 0.30,
    latencyMin: 500,
    latencyMax: 1000,
    errorMessages: [
      'Queue backlog growing: depth 400',
      'DB write timeout on order insert',
      'Inventory check slow: 600ms',
      'Order processing delayed'
    ],
    infoMessages: [
      'Order created (delayed)',
      'Queue processing resumed',
      'Order queued for retry'
    ]
  },
  outage: {
    errorRate: 0.80,
    latencyMin: 2000,
    latencyMax: 5000,
    errorMessages: [
      'Queue depth critical: 900+ messages',
      'Order service DB unreachable',
      'Cannot write order: connection refused',
      'Message broker timeout',
      'Fatal: order processing halted'
    ],
    infoMessages: [
      'Order queued (fallback mode)'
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
  res.json({ service: 'order-service', scenario: currentScenario, status: 'running' });
});

const run = async () => {
  await producer.connect();
  console.log('Order simulator connected to Kafka');

  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const isError = Math.random() < scenario.errorRate;
    const latency = Math.floor(
      scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
    );
    const messages = isError ? scenario.errorMessages : scenario.infoMessages;
    const message = messages[Math.floor(Math.random() * messages.length)];

    const log = {
      service: 'order-service',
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
      service: 'order-service',
      errorRate: Math.min(1, scenario.errorRate + (Math.random() * 0.05 - 0.025)),
      latencyAvg: Math.floor(
        scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
      ),
      requestCount: Math.floor(Math.random() * 40) + 10,
      timestamp: Date.now(),
      scenario: currentScenario
    };

    await producer.send({
      topic: 'metrics-stream',
      messages: [{ value: JSON.stringify(metrics) }]
    });

    console.log(`[order][${currentScenario}] errorRate=${(metrics.errorRate * 100).toFixed(1)}% latency=${metrics.latencyAvg}ms`);
  }, 10000);
};

run().catch(console.error);
app.listen(3003, () => console.log('Order simulator control API running on port 3003'));