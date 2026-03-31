const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const cors       = require('cors');
const jwt        = require('jsonwebtoken');
const bcrypt     = require('bcryptjs');
const mongoose   = require('mongoose');
const { Kafka }  = require('kafkajs');
const axios      = require('axios');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'devops_incident_super_secret_key_2024';
const MONGO_URI  = process.env.MONGO_URI  ||
  'mongodb://admin:password123@localhost:27017/incident_db?authSource=admin';

const kafka = new Kafka({
  clientId: 'api-gateway',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

// Service URLs (internal Docker network)
const SERVICES = {
  logs:      process.env.LOG_SERVICE_URL      || 'http://log-ingestion-service:4001',
  anomaly:   process.env.ANOMALY_SERVICE_URL  || 'http://anomaly-detector:4002',
  incidents: process.env.INCIDENT_SERVICE_URL || 'http://incident-manager:4003',
  llm:       process.env.LLM_SERVICE_URL      || 'http://llm-diagnosis-service:4004',
  simulators: {
    payment:   process.env.PAYMENT_SIM_URL   || 'http://payment-simulator:3001',
    auth:      process.env.AUTH_SIM_URL      || 'http://auth-simulator:3002',
    order:     process.env.ORDER_SIM_URL     || 'http://order-simulator:3003',
    inventory: process.env.INVENTORY_SIM_URL || 'http://inventory-simulator:3004'
  }
};

// --- User Schema for auth ---
const userSchema = new mongoose.Schema({
  username:  { type: String, unique: true, required: true },
  password:  { type: String, required: true },
  role:      { type: String, default: 'admin' },
  createdAt: { type: Date, default: Date.now }
});
const User = mongoose.model('User', userSchema);

// --- Notification Schema ---
const notificationSchema = new mongoose.Schema({
  title:     String,
  message:   String,
  severity:  String,
  service:   String,
  read:      { type: Boolean, default: false },
  timestamp: { type: Date, default: Date.now }
});
const Notification = mongoose.model('Notification', notificationSchema);

// --- JWT middleware ---
const authMiddleware = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No token provided' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
};

// ============================================================
// AUTH ROUTES
// ============================================================
app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, password } = req.body;
    const existing = await User.findOne({ username });
    if (existing) return res.status(400).json({ error: 'User already exists' });
    const hashed = await bcrypt.hash(password, 10);
    const user   = new User({ username, password: hashed });
    await user.save();
    const token = jwt.sign({ userId: user._id, username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, token, username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ userId: user._id, username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ success: true, token, username });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// LOGS ROUTES
// ============================================================
app.get('/api/logs', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.logs}/logs`, { params: req.query });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/metrics', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.logs}/metrics`, { params: req.query });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/metrics/latest', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.logs}/metrics/latest`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// INCIDENTS ROUTES
// ============================================================
app.get('/api/incidents', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.incidents}/incidents`, { params: req.query });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/incidents/:id', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.incidents}/incidents/${req.params.id}`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/incidents/:id/resolve', authMiddleware, async (req, res) => {
  try {
    const response = await axios.put(`${SERVICES.incidents}/incidents/${req.params.id}/resolve`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/analytics', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.incidents}/analytics`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// ALERT RULES ROUTES
// ============================================================
app.get('/api/rules', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.anomaly}/rules`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/rules', authMiddleware, async (req, res) => {
  try {
    const response = await axios.post(`${SERVICES.anomaly}/rules`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/rules/:id', authMiddleware, async (req, res) => {
  try {
    const response = await axios.put(`${SERVICES.anomaly}/rules/${req.params.id}`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/rules/:id', authMiddleware, async (req, res) => {
  try {
    const response = await axios.delete(`${SERVICES.anomaly}/rules/${req.params.id}`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// LLM / DIAGNOSIS ROUTES
// ============================================================
app.get('/api/diagnoses', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.llm}/diagnoses`, { params: req.query });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/diagnoses/:incidentId', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.llm}/diagnoses/${req.params.incidentId}`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/chat', authMiddleware, async (req, res) => {
  try {
    const response = await axios.post(`${SERVICES.llm}/chat`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/chat/history', authMiddleware, async (req, res) => {
  try {
    const response = await axios.get(`${SERVICES.llm}/chat/history`);
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// CHAOS CONTROL (Scenario switcher)
// ============================================================
app.post('/api/chaos/:service', authMiddleware, async (req, res) => {
  try {
    const { service } = req.params;
    const { scenario } = req.body;
    const simUrls = SERVICES.simulators;

    if (!simUrls[service]) {
      return res.status(400).json({ error: `Unknown service: ${service}` });
    }

    const response = await axios.post(`${simUrls[service]}/scenario`, { scenario });
    res.json(response.data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/chaos/status', authMiddleware, async (req, res) => {
  try {
    const statuses = await Promise.allSettled([
      axios.get(`${SERVICES.simulators.payment}/health`),
      axios.get(`${SERVICES.simulators.auth}/health`),
      axios.get(`${SERVICES.simulators.order}/health`),
      axios.get(`${SERVICES.simulators.inventory}/health`)
    ]);

    const result = statuses.map((s, i) => {
      const names = ['payment', 'auth', 'order', 'inventory'];
      return {
        service:  names[i],
        status:   s.status === 'fulfilled' ? s.value.data : { error: 'unreachable' }
      };
    });
    res.json({ simulators: result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// NOTIFICATIONS ROUTES
// ============================================================
app.get('/api/notifications', authMiddleware, async (req, res) => {
  try {
    const notifications = await Notification.find()
      .sort({ timestamp: -1 })
      .limit(50);
    const unreadCount = await Notification.countDocuments({ read: false });
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/notifications/read-all', authMiddleware, async (req, res) => {
  try {
    await Notification.updateMany({ read: false }, { read: true });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================
// HEALTH
// ============================================================
app.get('/api/health', (req, res) => {
  res.json({ service: 'api-gateway', status: 'running', timestamp: Date.now() });
});

// ============================================================
// WEBSOCKET — real-time push to frontend
// ============================================================
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);
  socket.on('disconnect', () => console.log(`Client disconnected: ${socket.id}`));
});

// Kafka consumer — forward events to WebSocket clients
const startKafkaConsumer = async () => {
  const consumer = kafka.consumer({ groupId: 'api-gateway-group' });
  await consumer.connect();

  await consumer.subscribe({ topic: 'raw-logs',       fromBeginning: false });
  await consumer.subscribe({ topic: 'metrics-stream', fromBeginning: false });
  await consumer.subscribe({ topic: 'anomaly-events', fromBeginning: false });
  await consumer.subscribe({ topic: 'incident-events',fromBeginning: false });
  await consumer.subscribe({ topic: 'llm-diagnoses',  fromBeginning: false });

  console.log('API Gateway Kafka consumer running...');

  await consumer.run({
    eachMessage: async ({ topic, message }) => {
      try {
        const data = JSON.parse(message.value.toString());

        // Emit to all connected WebSocket clients
        switch (topic) {
          case 'raw-logs':
            io.emit('new-log', data);
            break;
          case 'metrics-stream':
            io.emit('metrics-update', data);
            break;
          case 'anomaly-events':
            io.emit('anomaly-detected', data);
            break;
          case 'incident-events':
            io.emit('incident-created', data);
            // Save in-app notification
            await Notification.create({
              title:    `New ${data.severity} incident`,
              message:  data.title,
              severity: data.severity,
              service:  data.service
            });
            break;
          case 'llm-diagnoses':
            io.emit('diagnosis-ready', data);
            break;
        }
      } catch (err) {
        console.error('Gateway Kafka error:', err.message);
      }
    }
  });
};

// ============================================================
// START
// ============================================================
const start = async () => {
  await mongoose.connect(MONGO_URI);
  console.log('API Gateway connected to MongoDB');

  // Seed default admin user
  const existing = await User.findOne({ username: 'admin' });
  if (!existing) {
    const hashed = await bcrypt.hash('admin123', 10);
    await User.create({ username: 'admin', password: hashed, role: 'admin' });
    console.log('Default admin user created: admin / admin123');
  }

  await startKafkaConsumer();

  server.listen(5000, () => {
    console.log('API Gateway running on port 5000');
    console.log('WebSocket server ready');
  });
};

start().catch(console.error);