import React, { useState, useEffect } from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import api from '../api';

export default function Layout() {
  const navigate     = useNavigate();
  const [unread, setUnread]   = useState(0);
  const [notices, setNotices] = useState([]);
  const [showBell, setShowBell] = useState(false);

  const fetchNotifications = async () => {
    try {
      const res = await api.get('/api/notifications');
      setUnread(res.data.unreadCount);
      setNotices(res.data.notifications);
    } catch {}
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 10000);
    return () => clearInterval(interval);
  }, []);

  const markAllRead = async () => {
    await api.put('/api/notifications/read-all');
    setUnread(0);
  };

  const logout = () => {
    localStorage.removeItem('token');
    navigate('/login');
  };

  const navItems = [
  { to: '/',            label: 'Dashboard'    },
  { to: '/incidents',   label: 'Incidents'    },
  { to: '/logs',        label: 'Logs'         },
  { to: '/analytics',   label: 'Analytics'    },
  { to: '/rules',       label: 'Alert Rules'  },
  { to: '/chaos',       label: 'Chaos Panel'  },
  { to: '/service-map', label: 'Service Map'  },
  ];

  const navStyle = ({ isActive }) => ({
    display: 'block',
    padding: '10px 16px',
    borderRadius: '8px',
    textDecoration: 'none',
    color: isActive ? '#fff' : '#94a3b8',
    background: isActive ? '#3b82f6' : 'transparent',
    marginBottom: '4px',
    fontSize: '14px'
  });

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      {/* Sidebar */}
      <div style={{
        width: '220px', background: '#1a1d27', padding: '20px 12px',
        display: 'flex', flexDirection: 'column', flexShrink: 0
      }}>
        <div style={{ marginBottom: '28px', padding: '0 8px' }}>
          <div style={{ fontSize: '16px', fontWeight: 700, color: '#fff' }}>
            DevOps IRA
          </div>
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
            Incident Response Assistant
          </div>
        </div>
        <nav style={{ flex: 1 }}>
          {navItems.map(item => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} style={navStyle}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <button onClick={logout} style={{
          padding: '10px 16px', background: 'transparent', border: '1px solid #374151',
          color: '#94a3b8', borderRadius: '8px', cursor: 'pointer', fontSize: '13px'
        }}>
          Logout
        </button>
      </div>

      {/* Main area */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* Topbar */}
        <div style={{
          height: '56px', background: '#1a1d27', borderBottom: '1px solid #2d3148',
          display: 'flex', alignItems: 'center', justifyContent: 'flex-end',
          padding: '0 24px', gap: '16px', flexShrink: 0
        }}>
          {/* Notification bell */}
          <div style={{ position: 'relative' }}>
            <button onClick={() => { setShowBell(!showBell); if (!showBell) markAllRead(); }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', fontSize: '20px' }}>
              🔔
              {unread > 0 && (
                <span style={{
                  position: 'absolute', top: '-4px', right: '-4px',
                  background: '#ef4444', color: '#fff', borderRadius: '50%',
                  fontSize: '10px', width: '16px', height: '16px',
                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>{unread}</span>
              )}
            </button>
            {showBell && (
              <div style={{
                position: 'absolute', right: 0, top: '36px', width: '320px',
                background: '#1e2235', border: '1px solid #2d3148', borderRadius: '10px',
                zIndex: 100, maxHeight: '300px', overflowY: 'auto'
              }}>
                {notices.length === 0
                  ? <div style={{ padding: '16px', color: '#64748b', fontSize: '13px' }}>No notifications</div>
                  : notices.map((n, i) => (
                    <div key={i} style={{
                      padding: '12px 16px', borderBottom: '1px solid #2d3148',
                      background: n.read ? 'transparent' : '#1a2a3a'
                    }}>
                      <div style={{
                        fontSize: '12px', fontWeight: 600,
                        color: n.severity === 'critical' ? '#ef4444' : '#f59e0b'
                      }}>{n.title}</div>
                      <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>{n.message}</div>
                    </div>
                  ))
                }
              </div>
            )}
          </div>
          <span style={{ fontSize: '13px', color: '#64748b' }}>
            {localStorage.getItem('username') || 'admin'}
          </span>
        </div>

        {/* Page content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
          <Outlet />
        </div>
      </div>
    </div>
  );
}