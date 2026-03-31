import React, { useEffect, useState } from 'react';
import api from '../api';

export default function Incidents() {
  const [incidents, setIncidents] = useState([]);
  const [filter,    setFilter]    = useState({ status: '', severity: '' });
  const [loading,   setLoading]   = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/incidents', { params: filter });
      setIncidents(res.data.incidents || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filter]);

  const resolve = async (id) => {
    await api.put(`/api/incidents/${id}/resolve`);
    load();
  };

  const sevColor = (s) => s === 'critical' ? '#ef4444' : '#f59e0b';

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Incidents
      </h2>

      {/* Filters */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '20px' }}>
        {[['status', ['', 'open', 'resolved']], ['severity', ['', 'warning', 'critical']]].map(([key, opts]) => (
          <select key={key} value={filter[key]}
            onChange={e => setFilter(f => ({ ...f, [key]: e.target.value }))}
            style={{
              padding: '8px 14px', background: '#1a1d27', border: '1px solid #2d3148',
              borderRadius: '8px', color: '#e2e8f0', fontSize: '13px'
            }}>
            {opts.map(o => <option key={o} value={o}>{o || `All ${key}s`}</option>)}
          </select>
        ))}
      </div>

      {/* Table */}
      {loading
        ? <div style={{ color: '#64748b' }}>Loading...</div>
        : incidents.length === 0
          ? <div style={{ color: '#64748b', padding: '40px', textAlign: 'center' }}>No incidents found</div>
          : incidents.map((inc) => (
            <div key={inc._id} style={{
              background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px',
              padding: '16px 20px', marginBottom: '12px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                    <span style={{
                      padding: '2px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: 600,
                      background: sevColor(inc.severity) + '22', color: sevColor(inc.severity)
                    }}>{inc.severity?.toUpperCase()}</span>
                    <span style={{
                      padding: '2px 10px', borderRadius: '20px', fontSize: '11px',
                      background: inc.status === 'open' ? '#164e6322' : '#14532d22',
                      color: inc.status === 'open' ? '#38bdf8' : '#4ade80'
                    }}>{inc.status}</span>
                  </div>
                  <div style={{ fontSize: '15px', fontWeight: 600, color: '#fff', marginBottom: '4px' }}>
                    {inc.title}
                  </div>
                  <div style={{ fontSize: '12px', color: '#64748b' }}>
                    Service: {inc.service} &nbsp;·&nbsp;
                    Started: {new Date(inc.startTime).toLocaleString()} &nbsp;·&nbsp;
                    Anomalies: {inc.anomalies?.length || 0}
                  </div>
                </div>
                {inc.status === 'open' && (
                  <button onClick={() => resolve(inc._id)} style={{
                    padding: '8px 16px', background: '#166534', border: 'none',
                    borderRadius: '8px', color: '#4ade80', cursor: 'pointer', fontSize: '12px',
                    fontWeight: 600, flexShrink: 0
                  }}>Mark Resolved</button>
                )}
              </div>
            </div>
          ))
      }
    </div>
  );
}