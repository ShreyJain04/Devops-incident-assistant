import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api';

export default function Login() {
  const navigate  = useNavigate();
  const [form, setForm]     = useState({ username: '', password: '' });
  const [error, setError]   = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/api/auth/login', form);
      localStorage.setItem('token',    res.data.token);
      localStorage.setItem('username', res.data.username);
      navigate('/');
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh', display: 'flex', alignItems: 'center',
      justifyContent: 'center', background: '#0f1117'
    }}>
      <div style={{
        background: '#1a1d27', padding: '40px', borderRadius: '16px',
        width: '360px', border: '1px solid #2d3148'
      }}>
        <h1 style={{ fontSize: '22px', fontWeight: 700, marginBottom: '6px', color: '#fff' }}>
          DevOps IRA
        </h1>
        <p style={{ color: '#64748b', fontSize: '13px', marginBottom: '28px' }}>
          Incident Response Assistant
        </p>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginBottom: '6px' }}>
              Username
            </label>
            <input
              type="text"
              value={form.username}
              onChange={e => setForm({ ...form, username: e.target.value })}
              style={{
                width: '100%', padding: '10px 14px', background: '#0f1117',
                border: '1px solid #2d3148', borderRadius: '8px',
                color: '#fff', fontSize: '14px', outline: 'none'
              }}
              placeholder="admin"
            />
          </div>
          <div style={{ marginBottom: '24px' }}>
            <label style={{ fontSize: '12px', color: '#94a3b8', display: 'block', marginBottom: '6px' }}>
              Password
            </label>
            <input
              type="password"
              value={form.password}
              onChange={e => setForm({ ...form, password: e.target.value })}
              style={{
                width: '100%', padding: '10px 14px', background: '#0f1117',
                border: '1px solid #2d3148', borderRadius: '8px',
                color: '#fff', fontSize: '14px', outline: 'none'
              }}
              placeholder="admin123"
            />
          </div>
          {error && (
            <div style={{
              padding: '10px', background: '#2d1515', border: '1px solid #7f1d1d',
              borderRadius: '8px', color: '#fca5a5', fontSize: '13px', marginBottom: '16px'
            }}>{error}</div>
          )}
          <button type="submit" disabled={loading} style={{
            width: '100%', padding: '12px', background: '#3b82f6',
            border: 'none', borderRadius: '8px', color: '#fff',
            fontSize: '14px', fontWeight: 600, cursor: 'pointer'
          }}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
        <p style={{ textAlign: 'center', marginTop: '16px', color: '#475569', fontSize: '12px' }}>
          Default: admin / admin123
        </p>
      </div>
    </div>
  );
}