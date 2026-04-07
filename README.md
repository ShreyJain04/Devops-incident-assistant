🔍 Overview

This project simulates a real-world production environment where multiple services continuously emit logs and metrics.

When failures occur, the system automatically:

Detects anomalies
Creates incidents
Generates AI-based root cause analysis (via Groq LLaMA 3)
Sends alert notifications
Updates a real-time dashboard

👉 All of this happens fully automated — no manual intervention required.

🏗️ Architecture
Service Simulators (4)
        ↓
   Apache Kafka (Event Bus)
        ↓
 ┌────────────────────────────────────┐
 │ Log Ingestion → MongoDB            │
 │ Anomaly Detector → anomaly-events  │
 │ Incident Manager → incident-events │
 │ LLM Diagnosis Service (Groq)       │
 │ Notification Service (Gmail)       │
 └────────────────────────────────────┘
        ↓
 API Gateway (Express + Socket.io)
        ↓
     React Dashboard
     
🧰 Tech Stack
Layer	               Technology
Frontend	           React, Recharts, React Flow, Socket.io-client
Backend	             Node.js, Express (11 microservices)
Messaging	           Apache Kafka + Zookeeper
Database	           MongoDB
AI / LLM	           Groq API — LLaMA 3.3 70B
Containers	         Docker, Docker Compose
Orchestration	       Kubernetes
Realtime	           Socket.io WebSockets
Auth	               JWT + bcrypt
Notifications	       Nodemailer + Gmail SMTP


⚙️ Microservices
Service	               Port	  Description
payment-simulator	     3001	  Simulates payment logs & metrics
auth-simulator	       3002	  Simulates authentication logs
order-simulator	       3003	  Simulates order service
inventory-simulator	   3004	  Simulates inventory service
log-ingestion-service	 4001	  Stores logs in MongoDB
anomaly-detector	     4002	  Detects anomalies from metrics
incident-manager	     4003	  Creates incidents from anomalies
llm-diagnosis-service	 4004	  AI-based root cause analysis
notification-service	 4005	  Sends email alerts
api-gateway	           5000	  REST + WebSocket gateway
frontend	             3000	  React dashboard


📡 Kafka Topics
Topic	          Producer	        Consumers
raw-logs	      Simulators	      Log Ingestion, API Gateway
metrics-stream	Simulators	      Anomaly Detector, API Gateway
anomaly-events	Anomaly Detector  Incident Manager, API Gateway
incident-events	Incident Manager	LLM, Notification, API Gateway
llm-diagnoses	  LLM Service	      API Gateway


📊 Dashboard Features
🔴 Live Log Feed — real-time streaming logs
📈 Metrics Charts — latency & error tracking
🚨 Incident Board — auto-generated incidents
🤖 AI Runbook Panel — root cause + fixes
🎮 Chaos Control Panel — simulate failures
🗺️ Service Dependency Map — real-time system graph
🔎 Log Search — filter logs by service/level
📊 Analytics — MTTR, trends, incidents breakdown
⚙️ Alert Rules — dynamic thresholds (no restart needed)
🔔 Notifications — in-app alerts
💬 AI Chat Assistant — query logs using natural language


🚀 Running Locally
Prerequisites
Docker Desktop (with Kubernetes enabled)
Node.js 18+
Groq API key
▶️ Start the System
# Clone repository
git clone https://github.com/YOUR_USERNAME/devops-incident-assistant.git
cd devops-incident-assistant

# Setup environment
cp .env.example .env

# Add required keys:
# GROQ_API_KEY, GMAIL_USER, GMAIL_APP_PASSWORD

# Run services
docker-compose up -d --build

👉 Open: http://localhost:3000

Login: admin / admin123

🧪 Demo: Trigger an Incident
# Simulate outage
curl -X POST http://localhost:3001/scenario \
  -H "Content-Type: application/json" \
  -d '{"scenario":"outage"}'

⏳ Within ~30 seconds:

Incident is created
AI diagnosis appears
Alerts are triggered
# Restore service
curl -X POST http://localhost:3001/scenario \
  -H "Content-Type: application/json" \
  -d '{"scenario":"normal"}'
☸️ Kubernetes Deployment
kubectl apply -f k8s/configmaps/
kubectl apply -f k8s/deployments/
kubectl apply -f k8s/hpa/
Verify
kubectl get pods
kubectl get hpa
🔄 Self-Healing Demo
kubectl delete pod -l app=payment-simulator
kubectl get pods -w
📈 Scaling Demo
kubectl scale deployment anomaly-detector --replicas=3
🔐 Environment Variables

Create a .env file:

GROQ_API_KEY=your_groq_api_key
JWT_SECRET=your_jwt_secret
GMAIL_USER=your_email@gmail.com
GMAIL_APP_PASSWORD=your_app_password
ALERT_EMAIL=recipient_email@gmail.com


💡 Key Concepts Demonstrated
⚡ Event-driven architecture — decoupled services via Kafka
🔁 Consumer groups — parallel processing
⏳ Eventual consistency — async workflows
📈 Horizontal scaling — auto-scale anomaly detector
🔄 Self-healing systems — Kubernetes restarts failed pods
📡 Real-time streaming — WebSockets + Kafka
🧠 RAG-based AI — logs → LLM → diagnosis
🔐 JWT authentication — secure APIs
📌 Summary

This project showcases a production-grade DevOps monitoring system combining:

Microservices
Streaming systems (Kafka)
AI diagnostics
Real-time dashboards
Cloud-native orchestration (Kubernetes)
