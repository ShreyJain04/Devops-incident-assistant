import React, { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, CartesianGrid } from 'recharts';
import api from '../api';

const COLORS = ['#ef4444', '#3b82f6', '#f59e0b', '#10b981', '#8b5cf6'];

export default function Analytics() {
  const [data, setData] = useState(null);

  useEffect(() => {
    api.get('/api/analytics').then(res => setData(res.data)).catch(() => {});
  }, []);

  if (!data) return <div style={{ color: '#64748b', padding: '40px' }}>Loading analytics...</div>;

  const byService = (data.byService || []).map(d => ({ name: d._id?.replace('-service',''), count: d.count }));
  const bySeverity = (data.bySeverity || []).map(d => ({ name: d._id, value: d.count }));
  const mttr = data.avgResolutionTime ? Math.round(data.avgResolutionTime / 60000) : 0;

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Analytics &amp; Insights
      </h2>

      {/* KPI cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '24px' }}>
        {[
          ['Total Incidents (7d)', data.recentCount, '#3b82f6'],
          ['Avg Resolution Time', `${mttr} min`, '#10b981'],
          ['Active Right Now', (data.byService || []).reduce((a, b) => a + b.count, 0), '#f59e0b']
        ].map(([label, value, color]) => (
          <div key={label} style={{
            background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', padding: '20px'
          }}>
            <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '8px', textTransform: 'uppercase' }}>{label}</div>
            <div style={{ fontSize: '28px', fontWeight: 700, color }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>

        {/* Incidents by service */}
        <div style={{ background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', padding: '20px' }}>
          <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '16px', textTransform: 'uppercase', fontWeight: 600 }}>
            Incidents by service (7d)
          </div>
          {byService.length === 0
            ? <div style={{ color: '#64748b', textAlign: 'center', padding: '20px' }}>No data yet</div>
            : <ResponsiveContainer width="100%" height={200}>
                <BarChart data={byService}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#2d3148" />
                  <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 11 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 11 }} />
                  <Tooltip contentStyle={{ background: '#1e2235', border: '1px solid #2d3148' }} />
                  <Bar dataKey="count" fill="#3b82f6" radius={[4,4,0,0]} />
                </BarChart>
              </ResponsiveContainer>
          }
        </div>

        {/* Incidents by severity */}
        <div style={{ background: '#1a1d27', border: '1px solid #2d3148', borderRadius: '12px', padding: '20px' }}>
          <div style={{ fontSize: '11px', color: '#64748b', marginBottom: '16px', textTransform: 'uppercase', fontWeight: 600 }}>
            Incidents by severity
          </div>
          {bySeverity.length === 0
            ? <div style={{ color: '#64748b', textAlign: 'center', padding: '20px' }}>No data yet</div>
            : <>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={bySeverity} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({ name, value }) => `${name}: ${value}`}>
                      {bySeverity.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ background: '#1e2235', border: '1px solid #2d3148' }} />
                  </PieChart>
                </ResponsiveContainer>
              </>
          }
        </div>
      </div>
    </div>
  );
}