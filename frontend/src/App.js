import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login       from './pages/Login';
import Dashboard   from './pages/Dashboard';
import Incidents   from './pages/Incidents';
import Logs        from './pages/Logs';
import Analytics   from './pages/Analytics';
import Rules       from './pages/Rules';
import ChaosPanel  from './pages/ChaosPanel';
import ServiceMap  from './pages/ServiceMap';
import Layout      from './components/Layout';

const PrivateRoute = ({ children }) => {
  return localStorage.getItem('token') ? children : <Navigate to="/login" />;
};

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/" element={
          <PrivateRoute><Layout /></PrivateRoute>
        }>
          <Route index              element={<Dashboard />} />
          <Route path="incidents"   element={<Incidents />} />
          <Route path="logs"        element={<Logs />} />
          <Route path="analytics"   element={<Analytics />} />
          <Route path="rules"       element={<Rules />} />
          <Route path="chaos"       element={<ChaosPanel />} />
          <Route path="service-map" element={<ServiceMap />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}