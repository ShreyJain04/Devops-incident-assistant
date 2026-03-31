import React, { useEffect, useState } from 'react';
import api from '../api';

const SERVICES = ['payment-service', 'auth-service', 'order-service', 'inventory-service'];
const METRICS  = ['errorRate', 'latencyAvg'];

export default function Rules() {
  const [rules,   setRules]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [form,    setForm]    = useState({
    service: 'payment-service', metric: 'errorRate',
    threshold: '', duration: 30000, severity: 'warning', enabled: true
  });
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/rules');
      setRules(res.data.rules || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!form.threshold) return;
    setSaving(true);
    try {
      await api.post('/api/rules', {
        ...form,
        threshold: parseFloat(form.threshold),
        duration:  parseInt(form.duration)
      });
      setForm({ service: 'payment-service', metric: 'errorRate', threshold: '', duration: 30000, severity: 'warning', enabled: true });
      load();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (rule) => {
    await api.put(`/api/rules/${rule._id}`, { ...rule, enabled: !rule.enabled });
    load();
  };

  const remove = async (id) => {
    await api.delete(`/api/rules/${id}`);
    load();
  };

  const inp = {
    padding: '9px 12px', background: '#0f1117', border: '1px solid #2d3148',
    borderRadius: '8px', color: '#fff', fontSize: '13px', outline: 'none'
  };

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Alert Rules
      </h2>

      {/* Add rule form */}
      <div style={{
        background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px',
        padding: '20px', marginBottom: '24px'
      }}>
        <div style={{ fontSize: '13px', fontWeight: 600, color: '#94a3b8', marginBottom: '16px' }}>
          Add new rule
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr) auto', gap: '10px', alignItems: 'end' }}>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '5px' }}>Service</div>
            <select value={form.service} onChange={e => setForm(f => ({ ...f, service: e.target.value }))} style={inp}>
              {SERVICES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '5px' }}>Metric</div>
            <select value={form.metric} onChange={e => setForm(f => ({ ...f, metric: e.target.value }))} style={inp}>
              {METRICS.map(m => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '5px' }}>
              Threshold {form.metric === 'errorRate' ? '(0-1)' : '(ms)'}
            </div>
            <input type="number" value={form.threshold}
              onChange={e => setForm(f => ({ ...f, threshold: e.target.value }))}
              placeholder={form.metric === 'errorRate' ? '0.15' : '500'}
              style={{ ...inp, width: '100%' }} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '5px' }}>Duration (ms)</div>
            <input type="number" value={form.duration}
              onChange={e => setForm(f => ({ ...f, duration: e.target.value }))}
              style={{ ...inp, width: '100%' }} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '5px' }}>Severity</div>
            <select value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value }))} style={inp}>
              <option value="warning">warning</option>
              <option value="critical">critical</option>
            </select>
          </div>
          <button onClick={save} disabled={saving} style={{
            padding: '9px 20px', background: '#3b82f6', border: 'none',
            borderRadius: '8px', color: '#fff', cursor: 'pointer', fontSize: '13px', fontWeight: 600
          }}>{saving ? '...' : 'Add'}</button>
        </div>
      </div>

      {/* Rules list */}
      {loading
        ? <div style={{ color: '#64748b' }}>Loading...</div>
        : rules.map(rule => (
          <div key={rule._id} style={{
            background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '10px',
            padding: '14px 20px', marginBottom: '10px',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            opacity: rule.enabled ? 1 : 0.5
          }}>
            <div style={{ fontSize: '13px', color: '#e2e8f0' }}>
              <span style={{ color: '#94a3b8' }}>{rule.service}</span>
              <span style={{ color: '#475569', margin: '0 8px' }}>·</span>
              <span style={{ color: '#94a3b8' }}>{rule.metric}</span>
              <span style={{ color: '#475569', margin: '0 8px' }}>≥</span>
              <span style={{ color: '#fff', fontWeight: 600 }}>{rule.threshold}</span>
              <span style={{ color: '#475569', margin: '0 8px' }}>for {rule.duration / 1000}s</span>
              <span style={{
                padding: '2px 8px', borderRadius: '20px', fontSize: '11px', marginLeft: '8px',
                background: rule.severity === 'critical' ? '#7f1d1d' : '#78350f',
                color: rule.severity === 'critical' ? '#fca5a5' : '#fcd34d'
              }}>{rule.severity}</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button onClick={() => toggle(rule)} style={{
                padding: '6px 14px', background: rule.enabled ? '#166534' : '#374151',
                border: 'none', borderRadius: '6px', color: rule.enabled ? '#4ade80' : '#94a3b8',
                cursor: 'pointer', fontSize: '12px'
              }}>{rule.enabled ? 'Enabled' : 'Disabled'}</button>
              <button onClick={() => remove(rule._id)} style={{
                padding: '6px 14px', background: '#7f1d1d', border: 'none',
                borderRadius: '6px', color: '#fca5a5', cursor: 'pointer', fontSize: '12px'
              }}>Delete</button>
            </div>
          </div>
        ))
      }
    </div>
  );
}