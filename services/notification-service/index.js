const { Kafka }    = require('kafkajs');
const nodemailer   = require('nodemailer');
const express      = require('express');

const app = express();
app.use(express.json());

const kafka = new Kafka({
  clientId: 'notification-service',
  brokers: [process.env.KAFKA_BROKER || 'localhost:9092'],
  retry: { retries: 10, initialRetryTime: 3000 }
});

// Gmail SMTP transporter
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_APP_PASSWORD  // Gmail App Password (not your login password)
  }
});

const ALERT_EMAIL = process.env.ALERT_EMAIL || process.env.GMAIL_USER;

const sendIncidentEmail = async (incident) => {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    console.log('Email not configured — skipping email notification');
    return;
  }

  const severityEmoji = incident.severity === 'critical' ? '🔴' : '🟡';

  const mailOptions = {
    from:    process.env.GMAIL_USER,
    to:      ALERT_EMAIL,
    subject: `${severityEmoji} [${incident.severity.toUpperCase()}] Incident: ${incident.title}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px;">
        <h2 style="color: ${incident.severity === 'critical' ? '#dc2626' : '#d97706'}">
          ${severityEmoji} ${incident.severity.toUpperCase()} INCIDENT DETECTED
        </h2>
        <table style="width:100%; border-collapse: collapse;">
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Title</td>
            <td style="padding: 8px; border: 1px solid #ddd;">${incident.title}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Service</td>
            <td style="padding: 8px; border: 1px solid #ddd;">${incident.service}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Severity</td>
            <td style="padding: 8px; border: 1px solid #ddd;">${incident.severity}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Time</td>
            <td style="padding: 8px; border: 1px solid #ddd;">${new Date(incident.timestamp).toISOString()}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border: 1px solid #ddd; font-weight: bold;">Affected Services</td>
            <td style="padding: 8px; border: 1px solid #ddd;">${incident.affectedServices?.join(', ')}</td>
          </tr>
        </table>
        <p style="margin-top: 20px; color: #666;">
          Check the DevOps Incident Dashboard for AI diagnosis and remediation steps.
        </p>
      </div>
    `
  };

  await transporter.sendMail(mailOptions);
  console.log(`Email notification sent for incident: ${incident.title}`);
};

app.get('/health', (req, res) => {
  res.json({
    service: 'notification-service',
    status:  'running',
    emailConfigured: !!(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)
  });
});

const run = async () => {
  const consumer = kafka.consumer({ groupId: 'notification-service-group' });
  await consumer.connect();
  await consumer.subscribe({ topic: 'incident-events', fromBeginning: false });

  console.log('Notification service running, watching incident-events...');

  await consumer.run({
    eachMessage: async ({ message }) => {
      try {
        const incident = JSON.parse(message.value.toString());
        console.log(`Notification triggered for: ${incident.title} [${incident.severity}]`);

        // Only email on critical incidents
        if (incident.severity === 'critical') {
          await sendIncidentEmail(incident);
        }
      } catch (err) {
        console.error('Notification error:', err.message);
      }
    }
  });
};

run().catch(console.error);
app.listen(4005, () => console.log('Notification service running on port 4005'));