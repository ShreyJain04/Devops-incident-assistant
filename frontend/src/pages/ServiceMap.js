import React, { useEffect, useState, useCallback } from 'react';
import ReactFlow, {
  Background, Controls, MiniMap,
  addEdge, useNodesState, useEdgesState
} from 'reactflow';
import 'reactflow/dist/style.css';
import api from '../api';

const initialNodes = [
  { id: 'api-gateway',        position: { x: 300, y: 50  }, data: { label: 'API Gateway'       }, style: { background: '#1e2235', color: '#fff', border: '1px solid #3b82f6', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'payment-service',    position: { x: 50,  y: 200 }, data: { label: 'Payment Service'   }, style: { background: '#1e2235', color: '#fff', border: '1px solid #2d3148', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'auth-service',       position: { x: 250, y: 200 }, data: { label: 'Auth Service'      }, style: { background: '#1e2235', color: '#fff', border: '1px solid #2d3148', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'order-service',      position: { x: 450, y: 200 }, data: { label: 'Order Service'     }, style: { background: '#1e2235', color: '#fff', border: '1px solid #2d3148', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'inventory-service',  position: { x: 650, y: 200 }, data: { label: 'Inventory Service' }, style: { background: '#1e2235', color: '#fff', border: '1px solid #2d3148', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'kafka',              position: { x: 300, y: 350 }, data: { label: 'Apache Kafka'      }, style: { background: '#1e2235', color: '#f59e0b', border: '1px solid #f59e0b', borderRadius: '8px', padding: '10px 20px' } },
  { id: 'mongodb',            position: { x: 300, y: 480 }, data: { label: 'MongoDB'           }, style: { background: '#1e2235', color: '#10b981', border: '1px solid #10b981', borderRadius: '8px', padding: '10px 20px' } },
];

const initialEdges = [
  { id: 'gw-pay',   source: 'api-gateway',       target: 'payment-service',   animated: false },
  { id: 'gw-auth',  source: 'api-gateway',       target: 'auth-service',      animated: false },
  { id: 'gw-ord',   source: 'api-gateway',       target: 'order-service',     animated: false },
  { id: 'gw-inv',   source: 'api-gateway',       target: 'inventory-service', animated: false },
  { id: 'pay-kfk',  source: 'payment-service',   target: 'kafka',             animated: true, style: { stroke: '#f59e0b' } },
  { id: 'auth-kfk', source: 'auth-service',      target: 'kafka',             animated: true, style: { stroke: '#f59e0b' } },
  { id: 'ord-kfk',  source: 'order-service',     target: 'kafka',             animated: true, style: { stroke: '#f59e0b' } },
  { id: 'inv-kfk',  source: 'inventory-service', target: 'kafka',             animated: true, style: { stroke: '#f59e0b' } },
  { id: 'kfk-db',   source: 'kafka',             target: 'mongodb',           animated: false, style: { stroke: '#10b981' } },
];

export default function ServiceMap() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [metrics, setMetrics] = useState({});

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/api/metrics/latest');
        const map = {};
        (res.data.metrics || []).forEach(m => { map[m.service] = m; });
        setMetrics(map);
      } catch {}
    };
    load();
    const interval = setInterval(load, 10000);
    return () => clearInterval(interval);
  }, []);

  // Color nodes based on health
  useEffect(() => {
    const getColor = (svcKey) => {
      const m = metrics[svcKey];
      if (!m) return '#2d3148';
      if (m.errorRate > 0.5) return '#ef4444';
      if (m.errorRate > 0.1) return '#f59e0b';
      return '#10b981';
    };

    setNodes(nds => nds.map(n => {
      const serviceKey = n.id.includes('-service') ? n.id : null;
      if (!serviceKey) return n;
      const borderColor = getColor(serviceKey);
      return { ...n, style: { ...n.style, border: `1px solid ${borderColor}` } };
    }));
  }, [metrics]);

  const onConnect = useCallback((params) => setEdges(eds => addEdge(params, eds)), []);

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 700, marginBottom: '20px', color: '#fff' }}>
        Service Dependency Map
      </h2>
      <div style={{ fontSize: '12px', color: '#64748b', marginBottom: '16px' }}>
        Node borders: <span style={{ color: '#10b981' }}>● healthy</span>
        &nbsp;· <span style={{ color: '#f59e0b' }}>● degraded</span>
        &nbsp;· <span style={{ color: '#ef4444' }}>● down</span>
      </div>
      <div style={{
        height: '560px', background: '#0f1117', border: '1px solid #2d3148',
        borderRadius: '12px', overflow: 'hidden'
      }}>
        <ReactFlow
          nodes={nodes} edges={edges}
          onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          fitView
        >
          <Background color="#2d3148" gap={20} />
          <Controls />
          <MiniMap style={{ background: '#1a1d27' }} />
        </ReactFlow>
      </div>
    </div>
  );
}