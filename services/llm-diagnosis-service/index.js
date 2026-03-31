const { Kafka } = require('kafkajs');
const mongoose  = require('mongoose');
const express   = require('express');
const Groq      = require('groq-sdk');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'llm-diagnosis-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

const MONGO_URI  = process.env.MONGO_URI ||
  'mongodb://admin:password123@localhost:27017/incident_db?authSource=admin';
const GROQ_API_KEY = process.env.GROQ_API_KEY;

const groq = new Groq({ apiKey: GROQ_API_KEY });

// --- Schemas ---
const logSchema = new mongoose.Schema({
  service:   String,
  level:     String,
  message:   String,
  latency:   Number,
  traceId:   String,
  timestamp: Date,
  scenario:  String
});

const diagnosisSchema = new mongoose.Schema({
  incidentId:        { type: String, required: true, index: true },
  service:           String,
  severity:          String,
  rootCause:         String,
  immediateSteps:    [String],
  preventiveMeasures:[String],
  confidence:        Number,
  rawResponse:       String,
  timestamp:         { type: Date, default: Date.now }
});

const chatSchema = new mongoose.Schema({
  question:  String,
  answer:    String,
  timestamp: { type: Date, default: Date.now }
});

const Log       = mongoose.model('Log',       logSchema);
const Diagnosis = mongoose.model('Diagnosis', diagnosisSchema);
const Chat      = mongoose.model('Chat',      chatSchema);

// --- Build diagnosis prompt ---
const buildDiagnosisPrompt = (incident, recentLogs) => {
  const logLines = recentLogs
    .map(l => `[${l.level}] ${new Date(l.timestamp).toISOString()} - ${l.message} (latency: ${l.latency}ms)`)
    .join('\n');

  return `You are a senior DevOps/SRE engineer analyzing a production incident.

INCIDENT DETAILS:
- Service: ${incident.service}
- Severity: ${incident.severity}
- Title: ${incident.title}
- Started: ${new Date(incident.timestamp).toISOString()}

RECENT ERROR LOGS (last 50 entries):
${logLines}

Based on these logs, provide a detailed analysis. Respond ONLY with valid JSON in this exact format:
{
  "rootCause": "2-3 sentence explanation of the most likely root cause",
  "immediateSteps": [
    "Step 1: specific action to take right now",
    "Step 2: another immediate action",
    "Step 3: follow-up action"
  ],
  "preventiveMeasures": [
    "Long-term fix 1",
    "Long-term fix 2"
  ],
  "confidence": 85
}`;
};

// --- Call Groq API ---
const getDiagnosis = async (incident, recentLogs) => {
  const prompt = buildDiagnosisPrompt(incident, recentLogs);

  const completion = await groq.chat.completions.create({
    model: 'llama-3.3-70b-versatile',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.3,
    max_tokens: 1024
  });

  const raw = completion.choices[0].message.content;

  // Parse JSON from response
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('LLM did not return valid JSON');

  const parsed = JSON.parse(jsonMatch[0]);
  return { ...parsed, rawResponse: raw };
};

// --- Chat assistant: natural language log querying ---
const buildChatPrompt = (question, context) => {
  return `You are a DevOps assistant with access to a log monitoring system.

The user asked: "${question}"

Here is recent system context:
${context}

Answer the question clearly and concisely in plain English. 
If you need to reference specific numbers, use the data provided.
Keep your answer under 150 words.`;
};

// --- API Routes ---
app.get('/diagnoses', async (req, res) => {
  try {
    const { incidentId } = req.query;
    const filter = incidentId ? { incidentId } : {};
    const diagnoses = await Diagnosis.find(filter).sort({ timestamp: -1 }).limit(20);
    res.json({ diagnoses });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/diagnoses/:incidentId', async (req, res) => {
  try {
    const diagnosis = await Diagnosis.findOne({ incidentId: req.params.incidentId })
      .sort({ timestamp: -1 });
    if (!diagnosis) return res.status(404).json({ error: 'No diagnosis found' });
    res.json({ diagnosis });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Manual diagnosis trigger
app.post('/diagnose', async (req, res) => {
  try {
    const { incidentId, service, severity, title } = req.body;

    const recentLogs = await Log.find({
      service,
      level: 'ERROR'
    })
      .sort({ timestamp: -1 })
      .limit(50);

    if (recentLogs.length === 0) {
      return res.status(400).json({ error: 'No error logs found for this service' });
    }

    const result = await getDiagnosis({ incidentId, service, severity, title }, recentLogs);

    const diagnosis = new Diagnosis({
      incidentId,
      service,
      severity,
      ...result
    });
    await diagnosis.save();

    res.json({ success: true, diagnosis });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// AI chat endpoint
app.post('/chat', async (req, res) => {
  try {
    const { question } = req.body;
    if (!question) return res.status(400).json({ error: 'Question is required' });

    // Build context from recent logs and metrics
    const [recentErrors, services] = await Promise.all([
      Log.find({ level: 'ERROR' })
        .sort({ timestamp: -1 })
        .limit(20),
      Log.aggregate([
        { $match: { timestamp: { $gte: new Date(Date.now() - 3600000) } } },
        { $group: {
          _id: '$service',
          errorCount: { $sum: { $cond: [{ $eq: ['$level', 'ERROR'] }, 1, 0] } },
          totalCount: { $sum: 1 }
        }}
      ])
    ]);

    const context = `
Recent errors (last 20):
${recentErrors.map(l => `- [${l.service}] ${l.message}`).join('\n')}

Service stats (last hour):
${services.map(s => `- ${s._id}: ${s.errorCount} errors out of ${s.totalCount} total logs`).join('\n')}
    `.trim();

    const completion = await groq.chat.completions.create({
      model: 'llama-3.3-70b-versatile',
      messages: [{ role: 'user', content: buildChatPrompt(question, context) }],
      temperature: 0.5,
      max_tokens: 300
    });

    const answer = completion.choices[0].message.content;

    // Save chat history
    await Chat.create({ question, answer });

    res.json({ answer });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/chat/history', async (req, res) => {
  try {
    const history = await Chat.find().sort({ timestamp: -1 }).limit(20);
    res.json({ history });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ service: 'llm-diagnosis-service', status: 'running', groq: !!GROQ_API_KEY });
});

// --- Kafka consumer ---
const run = async () => {
  await mongoose.connect(MONGO_URI);
  console.log('LLM diagnosis service connected to MongoDB');

  if (!GROQ_API_KEY) {
    console.error('ERROR: GROQ_API_KEY not set!');
    process.exit(1);
  }
  console.log('Groq API key loaded successfully');

  const consumer = kafka.consumer({ groupId: 'llm-diagnosis-group' });
  const producer  = kafka.producer();

  await consumer.connect();
  await producer.connect();
  await consumer.subscribe({ topic: 'incident-events', fromBeginning: false });

  console.log('LLM diagnosis service running, watching incident-events...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const incident = JSON.parse(message.value.toString());
        console.log(`Diagnosing incident: ${incident.title}`);

        // Fetch recent error logs for the affected service
        const recentLogs = await Log.find({
          service: incident.service,
          level:   'ERROR'
        })
          .sort({ timestamp: -1 })
          .limit(50);

        if (recentLogs.length === 0) {
          console.log(`No error logs found for ${incident.service}, skipping diagnosis`);
          return;
        }

        // Call Groq
        const result = await getDiagnosis(incident, recentLogs);
        console.log(`Diagnosis complete for ${incident.service}: confidence=${result.confidence}%`);

        // Save to MongoDB
        const diagnosis = new Diagnosis({
          incidentId: incident.incidentId.toString(),
          service:    incident.service,
          severity:   incident.severity,
          ...result
        });
        await diagnosis.save();

        // Publish to llm-diagnoses topic
        await producer.send({
          topic:    'llm-diagnoses',
          messages: [{
            value: JSON.stringify({
              incidentId:         incident.incidentId,
              service:            incident.service,
              severity:           incident.severity,
              rootCause:          result.rootCause,
              immediateSteps:     result.immediateSteps,
              preventiveMeasures: result.preventiveMeasures,
              confidence:         result.confidence,
              timestamp:          Date.now()
            })
          }]
        });

        console.log(`Diagnosis published to llm-diagnoses topic`);
      } catch (err) {
        console.error('LLM diagnosis error:', err.message);
      }
    }
  });
};

run().catch(console.error);
app.listen(4004, () => console.log('LLM diagnosis service API running on port 4004'));