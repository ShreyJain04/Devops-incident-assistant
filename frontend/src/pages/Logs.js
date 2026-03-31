import React, { useState, useEffect } from 'react';
import api from '../api';

export default function Logs() {
  const [logs,    setLogs]    = useState([]);
  const [total,   setTotal]   = useState(0);
  const [page,    setPage]    = useState(1);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = useState({ service: '', level: '', search: '' });
  const [search,  setSearch]  = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/logs', {
        params: { ...filters, search, page, limit: 50 }
      });
      setLogs(res.data.logs || []);
      setTotal(res.data.total || 0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filters, page]);

  const levelColor = (l) => l === 'ERROR' ? '#ef4444' : l === 'WARN' ? '#f59e0b' : '#64748b';

  const services  = ['', 'payment-service', 'auth-service', 'order-service', 'inventory-service'];
  const levels    = ['', 'ERROR', 'WARN', 'INFO'];

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Log Search &amp; Explorer
      </h2>

      {/* Search + filters */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
        <input
          placeholder="Search logs..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && load()}
          style={{
            flex: 1, minWidth: '200px', padding: '9px 14px', background: '#1a1d27',
            border: '1px solid #2d3148', borderRadius: '8px', color: '#fff', fontSize: '13px', outline: 'none'
          }}
        />
        <button onClick={load} style={{
          padding: '9px 20px', background: '#3b82f6', border: 'none',
          borderRadius: '8px', color: '#fff', cursor: 'pointer', fontSize: '13px'
        }}>Search</button>
        {[['service', services], ['level', levels]].map(([key, opts]) => (
          <select key={key} value={filters[key]}
            onChange={e => { setFilters(f => ({ ...f, [key]: e.target.value })); setPage(1); }}
            style={{
              padding: '9px 14px', background: '#1a1d27', border: '1px solid #2d3148',
              borderRadius: '8px', color: '#e2e8f0', fontSize: '13px'
            }}>
            {opts.map(o => <option key={o} value={o}>{o || `All ${key}s`}</option>)}
          </select>
        ))}
      </div>

      <div style={{ color: '#64748b', fontSize: '12px', marginBottom: '12px' }}>
        {total.toLocaleString()} logs found
      </div>

      {/* Log table */}
      <div style={{
        background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', overflow: 'hidden'
      }}>
        <div style={{
          display: 'grid', gridTemplateColumns: '140px 100px 120px 1fr 80px',
          padding: '10px 16px', borderBottom: '1px solid #2d3148',
          fontSize: '11px', color: '#64748b', fontWeight: 600, textTransform: 'uppercase'
        }}>
          <span>Time</span><span>Level</span><span>Service</span><span>Message</span><span>Latency</span>
        </div>
        {loading
          ? <div style={{ padding: '20px', color: '#64748b', textAlign: 'center' }}>Loading...</div>
          : logs.map((log, i) => (
            <div key={i} style={{
              display: 'grid', gridTemplateColumns: '140px 100px 120px 1fr 80px',
              padding: '8px 16px', borderBottom: '1px solid #1e2235',
              fontSize: '12px', fontFamily: 'monospace',
              background: log.level === 'ERROR' ? '#1a0f0f' : 'transparent'
            }}>
              <span style={{ color: '#475569' }}>{new Date(log.timestamp).toLocaleTimeString()}</span>
              <span style={{ color: levelColor(log.level), fontWeight: 600 }}>{log.level}</span>
              <span style={{ color: '#64748b' }}>{log.service?.replace('-service', '')}</span>
              <span style={{ color: '#e2e8f0' }}>{log.message}</span>
              <span style={{ color: '#475569' }}>{log.latency}ms</span>
            </div>
          ))
        }
      </div>

      {/* Pagination */}
      <div style={{ display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'center' }}>
        <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} style={{
          padding: '8px 16px', background: '#1a1d27', border: '1px solid #2d3148',
          borderRadius: '8px', color: '#94a3b8', cursor: 'pointer', fontSize: '13px'
        }}>Previous</button>
        <span style={{ padding: '8px 16px', color: '#64748b', fontSize: '13px' }}>Page {page}</span>
        <button onClick={() => setPage(p => p + 1)} disabled={logs.length < 50} style={{
          padding: '8px 16px', background: '#1a1d27', border: '1px solid #2d3148',
          borderRadius: '8px', color: '#94a3b8', cursor: 'pointer', fontSize: '13px'
        }}>Next</button>
      </div>
    </div>
  );
}