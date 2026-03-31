const { Kafka } = require('kafkajs');
const { randomUUID: uuidv4 } = require('crypto');
const express = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'auth-simulator',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const producer = kafka.producer();

const scenarios = {
  normal: {
    errorRate: 0.01,
    latencyMin: 20,
    latencyMax: 80,
    errorMessages: [
      'Invalid token signature',
      'Token expired for user session'
    ],
    infoMessages: [
      'Token validated successfully',
      'User authenticated',
      'Session refreshed',
      'Password reset email sent',
      'OAuth2 token issued'
    ]
  },
  degraded: {
    errorRate: 0.25,
    latencyMin: 300,
    latencyMax: 700,
    errorMessages: [
      'Token validation timeout',
      'JWT decode failed: malformed token',
      'Session store unreachable',
      'Rate limit approaching: 80% capacity'
    ],
    infoMessages: [
      'Token validated (slow)',
      'Auth retry succeeded',
      'Session restored from cache'
    ]
  },
  outage: {
    errorRate: 0.80,
    latencyMin: 2000,
    latencyMax: 3500,
    errorMessages: [
      'Auth service unreachable',
      'Session store connection failed',
      'Cannot verify token: Redis down',
      'Login failed: identity provider timeout',
      'Fatal: authentication backend unavailable'
    ],
    infoMessages: [
      'Token validated (cached fallback)'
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
  res.json({ service: 'auth-service', scenario: currentScenario, status: 'running' });
});

const run = async () => {
  await producer.connect();
  console.log('Auth simulator connected to Kafka');

  setInterval(async () => {
    const scenario = scenarios[currentScenario];
    const isError = Math.random() < scenario.errorRate;
    const latency = Math.floor(
      scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
    );
    const messages = isError ? scenario.errorMessages : scenario.infoMessages;
    const message = messages[Math.floor(Math.random() * messages.length)];

    const log = {
      service: 'auth-service',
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
      service: 'auth-service',
      errorRate: Math.min(1, scenario.errorRate + (Math.random() * 0.05 - 0.025)),
      latencyAvg: Math.floor(
        scenario.latencyMin + Math.random() * (scenario.latencyMax - scenario.latencyMin)
      ),
      requestCount: Math.floor(Math.random() * 80) + 20,
      timestamp: Date.now(),
      scenario: currentScenario
    };

    await producer.send({
      topic: 'metrics-stream',
      messages: [{ value: JSON.stringify(metrics) }]
    });

    console.log(`[auth][${currentScenario}] errorRate=${(metrics.errorRate * 100).toFixed(1)}% latency=${metrics.latencyAvg}ms`);
  }, 10000);
};

run().catch(console.error);
app.listen(3002, () => console.log('Auth simulator control API running on port 3002'));