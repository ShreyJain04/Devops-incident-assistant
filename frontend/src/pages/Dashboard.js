import React, { useEffect, useState, useRef } from 'react';
import { io } from 'socket.io-client';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import api from '../api';

const SOCKET_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const Card = ({ children, style }) => (
  <div style={{
    background: '#1a1d27', border: '1px solid #2d3148',
    borderRadius: '12px', padding: '20px', ...style
  }}>{children}</div>
);

const Label = ({ children }) => (
  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
    {children}
  </div>
);

export default function Dashboard() {
  const socketRef = useRef(null);

  const [logs,       setLogs]       = useState([]);
  const [metrics,    setMetrics]    = useState({});
  const [incidents,  setIncidents]  = useState([]);
  const [diagnoses,  setDiagnoses]  = useState({});
  const [chartData,  setChartData]  = useState([]);
  const [chatQ,      setChatQ]      = useState('');
  const [chatA,      setChatA]      = useState('');
  const [chatLoading,setChatLoading]= useState(false);

  // Fetch initial data
  useEffect(() => {
    const load = async () => {
      try {
        const [incRes, metRes, diagRes] = await Promise.all([
          api.get('/api/incidents?status=open&limit=10'),
          api.get('/api/metrics/latest'),
          api.get('/api/diagnoses')
        ]);
        setIncidents(incRes.data.incidents || []);

        // Build metrics map by service
        const map = {};
        (metRes.data.metrics || []).forEach(m => { map[m.service] = m; });
        setMetrics(map);

        // Build diagnoses map by incidentId
        const dmap = {};
        (diagRes.data.diagnoses || []).forEach(d => { dmap[d.incidentId] = d; });
        setDiagnoses(dmap);
      } catch {}
    };
    load();
  }, []);

  // WebSocket
  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    socket.on('new-log', (log) => {
      setLogs(prev => [log, ...prev].slice(0, 100));
    });

    socket.on('metrics-update', (data) => {
      setMetrics(prev => ({ ...prev, [data.service]: data }));
      setChartData(prev => {
        const newPoint = {
          time: new Date().toLocaleTimeString(),
          [data.service]: parseFloat((data.errorRate * 100).toFixed(1))
        };
        return [...prev, newPoint].slice(-20);
      });
    });

    socket.on('incident-created', (data) => {
      setIncidents(prev => [data, ...prev].slice(0, 10));
    });

    socket.on('diagnosis-ready', (data) => {
      setDiagnoses(prev => ({ ...prev, [data.incidentId]: data }));
    });

    return () => socket.disconnect();
  }, []);

  const sendChat = async () => {
    if (!chatQ.trim()) return;
    setChatLoading(true);
    setChatA('');
    try {
      const res = await api.post('/api/chat', { question: chatQ });
      setChatA(res.data.answer);
    } catch {
      setChatA('Error contacting AI assistant.');
    } finally {
      setChatLoading(false);
    }
  };

  const services = ['payment-service', 'auth-service', 'order-service', 'inventory-service'];

  const getStatusColor = (service) => {
    const m = metrics[service];
    if (!m) return '#64748b';
    if (m.errorRate > 0.5) return '#ef4444';
    if (m.errorRate > 0.1) return '#f59e0b';
    return '#10b981';
  };

  const getStatusLabel = (service) => {
    const m = metrics[service];
    if (!m) return 'UNKNOWN';
    if (m.errorRate > 0.5) return 'DOWN';
    if (m.errorRate > 0.1) return 'DEGRADED';
    return 'HEALTHY';
  };

  const latestIncident = incidents[0];
  const latestDiagnosis = latestIncident ? diagnoses[latestIncident.incidentId || latestIncident._id] : null;

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Live Dashboard
      </h2>

      {/* Service Health Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '20px' }}>
        {services.map(svc => (
          <Card key={svc}>
            <div style={{ fontSize: '12px', color: '#94a3b8', marginBottom: '8px' }}>
              {svc.replace('-service', '')}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
              <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: getStatusColor(svc), display: 'inline-block' }} />
              <span style={{ fontSize: '13px', fontWeight: 600, color: getStatusColor(svc) }}>
                {getStatusLabel(svc)}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>
              Error: {metrics[svc] ? (metrics[svc].errorRate * 100).toFixed(1) : '—'}%
            </div>
            <div style={{ fontSize: '11px', color: '#64748b' }}>
              Latency: {metrics[svc]?.latencyAvg || '—'}ms
            </div>
          </Card>
        ))}
      </div>

      {/* Charts + Incidents */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>

        {/* Error rate chart */}
        <Card>
          <Label>Error rate over time (%)</Label>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#2d3148" />
              <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 10 }} interval="preserveStartEnd" />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} domain={[0, 100]} />
              <Tooltip contentStyle={{ background: '#1e2235', border: '1px solid #2d3148', borderRadius: '8px' }} />
              <Line type="monotone" dataKey="payment-service"   stroke="#ef4444" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="auth-service"      stroke="#3b82f6" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="order-service"     stroke="#f59e0b" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="inventory-service" stroke="#10b981" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', gap: '12px', marginTop: '8px', flexWrap: 'wrap' }}>
            {[['payment-service','#ef4444'],['auth-service','#3b82f6'],['order-service','#f59e0b'],['inventory-service','#10b981']].map(([s,c]) => (
              <span key={s} style={{ fontSize: '10px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: '8px', height: '2px', background: c, display: 'inline-block' }} />
                {s.replace('-service', '')}
              </span>
            ))}
          </div>
        </Card>

        {/* Active incidents */}
        <Card>
          <Label>Active incidents ({incidents.length})</Label>
          <div style={{ maxHeight: '220px', overflowY: 'auto' }}>
            {incidents.length === 0
              ? <div style={{ color: '#10b981', fontSize: '13px', padding: '20px 0', textAlign: 'center' }}>
                  All systems operational
                </div>
              : incidents.map((inc, i) => (
                <div key={i} style={{
                  padding: '10px 12px', borderRadius: '8px', marginBottom: '8px',
                  background: inc.severity === 'critical' ? '#2d1515' : '#2d2515',
                  border: `1px solid ${inc.severity === 'critical' ? '#7f1d1d' : '#78350f'}`
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '12px', fontWeight: 600, color: inc.severity === 'critical' ? '#fca5a5' : '#fcd34d' }}>
                      {inc.severity?.toUpperCase()}
                    </span>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>
                      {new Date(inc.timestamp || inc.startTime).toLocaleTimeString()}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#e2e8f0', marginTop: '4px' }}>
                    {inc.title}
                  </div>
                </div>
              ))
            }
          </div>
        </Card>
      </div>

      {/* Live logs + AI runbook */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '20px' }}>

        {/* Live log feed */}
        <Card>
          <Label>
            <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', marginRight: '6px', animation: 'pulse 1.5s infinite' }} />
            Live log feed
          </Label>
          <div style={{ fontFamily: 'monospace', fontSize: '11px', maxHeight: '240px', overflowY: 'auto' }}>
            {logs.length === 0
              ? <div style={{ color: '#64748b', padding: '8px 0' }}>Waiting for logs...</div>
              : logs.map((log, i) => (
                <div key={i} style={{
                  padding: '3px 0', borderBottom: '1px solid #1e2235',
                  color: log.level === 'ERROR' ? '#fca5a5' : log.level === 'WARN' ? '#fcd34d' : '#94a3b8',
                  display: 'flex', gap: '8px'
                }}>
                  <span style={{ color: '#475569', flexShrink: 0 }}>
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>
                  <span style={{ flexShrink: 0, color: '#64748b' }}>
                    [{log.service?.replace('-service', '')}]
                  </span>
                  <span>{log.message}</span>
                </div>
              ))
            }
          </div>
        </Card>

        {/* AI Runbook */}
        <Card>
          <Label>AI diagnosis — latest incident</Label>
          {!latestDiagnosis
            ? <div style={{ color: '#64748b', fontSize: '13px', padding: '20px 0', textAlign: 'center' }}>
                No active diagnosis. Trigger an incident to see AI analysis.
              </div>
            : <div style={{ fontSize: '12px' }}>
                <div style={{ color: '#94a3b8', marginBottom: '12px', lineHeight: 1.6 }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Root cause: </span>
                  {latestDiagnosis.rootCause}
                </div>
                <div style={{ color: '#64748b', fontWeight: 600, marginBottom: '6px', fontSize: '11px' }}>
                  REMEDIATION STEPS
                </div>
                <ol style={{ paddingLeft: '16px', color: '#94a3b8', lineHeight: 1.8 }}>
                  {(latestDiagnosis.immediateSteps || []).map((step, i) => (
                    <li key={i} style={{ fontSize: '11px', marginBottom: '4px' }}>{step}</li>
                  ))}
                </ol>
                <div style={{ marginTop: '10px', fontSize: '11px', color: '#64748b' }}>
                  Confidence: {latestDiagnosis.confidence}%
                </div>
              </div>
          }
        </Card>
      </div>

      {/* AI Chat Assistant */}
      <Card>
        <Label>AI Chat Assistant</Label>
        <div style={{ display: 'flex', gap: '10px', marginBottom: '12px' }}>
          <input
            value={chatQ}
            onChange={e => setChatQ(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sendChat()}
            placeholder="Ask about your logs... e.g. Which service has the most errors?"
            style={{
              flex: 1, padding: '10px 14px', background: '#0f1117',
              border: '1px solid #2d3148', borderRadius: '8px',
              color: '#fff', fontSize: '13px', outline: 'none'
            }}
          />
          <button onClick={sendChat} disabled={chatLoading} style={{
            padding: '10px 20px', background: '#3b82f6', border: 'none',
            borderRadius: '8px', color: '#fff', cursor: 'pointer', fontSize: '13px',
            fontWeight: 600, flexShrink: 0
          }}>
            {chatLoading ? '...' : 'Ask'}
          </button>
        </div>
        {chatA && (
          <div style={{
            padding: '12px 16px', background: '#0f1117', borderRadius: '8px',
            border: '1px solid #2d3148', fontSize: '13px', color: '#94a3b8', lineHeight: 1.7
          }}>
            {chatA}
          </div>
        )}
      </Card>
    </div>
  );
}