import React, { useState, useEffect } from 'react';
import api from '../api';

const SERVICES  = ['payment', 'auth', 'order', 'inventory'];
const SCENARIOS = [
  { key: 'normal',   label: 'Normal',   color: '#10b981', desc: 'Low error rate, normal latency' },
  { key: 'degraded', label: 'Degraded', color: '#f59e0b', desc: 'Elevated errors, high latency'  },
  { key: 'outage',   label: 'Outage',   color: '#ef4444', desc: 'Critical failure mode'          }
];

export default function ChaosPanel() {
  const [statuses, setStatuses] = useState({});
  const [loading,  setLoading]  = useState({});
  const [log,      setLog]      = useState([]);

  const fetchStatus = async () => {
    try {
      const res = await api.get('/api/chaos/status');
      const map = {};
      (res.data.simulators || []).forEach(s => {
        map[s.service] = s.status?.scenario || 'normal';
      });
      setStatuses(map);
    } catch {}
  };

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, []);

  const trigger = async (service, scenario) => {
    setLoading(l => ({ ...l, [`${service}-${scenario}`]: true }));
    try {
      await api.post(`/api/chaos/${service}`, { scenario });
      const entry = {
        time: new Date().toLocaleTimeString(),
        text: `${service}-service → ${scenario}`,
        color: SCENARIOS.find(s => s.key === scenario)?.color
      };
      setLog(prev => [entry, ...prev].slice(0, 20));
      fetchStatus();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(l => ({ ...l, [`${service}-${scenario}`]: false }));
    }
  };

  const restoreAll = async () => {
    await Promise.all(SERVICES.map(s => trigger(s, 'normal')));
  };

  const scenarioColor = (sc) => SCENARIOS.find(s => s.key === sc)?.color || '#64748b';

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 700, color: '#fff' }}>
          Chaos Control Panel
        </h2>
        <button onClick={restoreAll} style={{
          padding: '10px 20px', background: '#166534', border: 'none',
          borderRadius: '8px', color: '#4ade80', cursor: 'pointer', fontSize: '13px', fontWeight: 600
        }}>Restore All to Normal</button>
      </div>

      <div style={{
        background: '#2d1515', border: '1px solid #7f1d1d', borderRadius: '10px',
        padding: '12px 16px', marginBottom: '24px', fontSize: '12px', color: '#fca5a5'
      }}>
        Warning: Triggering outage scenarios will cause the anomaly detector to fire real incidents
        and the LLM to generate AI diagnoses. Use during demos to show the full pipeline in action.
      </div>

      {/* Service control grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '16px', marginBottom: '24px' }}>
        {SERVICES.map(svc => (
          <div key={svc} style={{
            background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', padding: '20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px' }}>
              <span style={{
                width: '10px', height: '10px', borderRadius: '50%',
                background: scenarioColor(statuses[svc] || 'normal'), display: 'inline-block'
              }} />
              <span style={{ fontSize: '15px', fontWeight: 600, color: '#fff' }}>
                {svc}-service
              </span>
              <span style={{
                marginLeft: 'auto', fontSize: '11px', padding: '2px 10px', borderRadius: '20px',
                background: scenarioColor(statuses[svc] || 'normal') + '22',
                color: scenarioColor(statuses[svc] || 'normal')
              }}>{statuses[svc] || 'normal'}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {SCENARIOS.map(sc => (
                <button key={sc.key}
                  onClick={() => trigger(svc, sc.key)}
                  disabled={loading[`${svc}-${sc.key}`] || statuses[svc] === sc.key}
                  title={sc.desc}
                  style={{
                    flex: 1, padding: '8px 4px', border: 'none', borderRadius: '8px',
                    fontSize: '12px', fontWeight: 600, cursor: 'pointer',
                    background: statuses[svc] === sc.key ? sc.color + '33' : '#0f1117',
                    color: statuses[svc] === sc.key ? sc.color : '#64748b',
                    outline: statuses[svc] === sc.key ? `1px solid ${sc.color}` : 'none'
                  }}>
                  {loading[`${svc}-${sc.key}`] ? '...' : sc.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Activity log */}
      <div style={{ background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', padding: '20px' }}>
        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase', marginBottom: '12px' }}>
          Chaos activity log
        </div>
        {log.length === 0
          ? <div style={{ color: '#64748b', fontSize: '13px' }}>No actions yet. Trigger a scenario above.</div>
          : log.map((entry, i) => (
            <div key={i} style={{
              display: 'flex', gap: '12px', padding: '6px 0',
              borderBottom: '1px solid #1e2235', fontSize: '12px', fontFamily: 'monospace'
            }}>
              <span style={{ color: '#475569' }}>{entry.time}</span>
              <span style={{ color: entry.color }}>{entry.text}</span>
            </div>
          ))
        }
      </div>
    </div>
  );
}