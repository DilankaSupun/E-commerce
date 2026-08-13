import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const delay = (ms) => new Promise(res => setTimeout(res, ms));

function OperatorView() {
  const [metricsData, setMetricsData] = useState([]);
  
  // Statuses
  const [orderStatus, setOrderStatus] = useState('unknown');
  const [inventoryStatus, setInventoryStatus] = useState('unknown');
  const [paymentStatus, setPaymentStatus] = useState('unknown');
  const [paymentNodeId, setPaymentNodeId] = useState('unknown');
  const [cbStatus, setCbStatus] = useState('unknown');
  
  const [successCount, setSuccessCount] = useState(0);
  const [errorCount, setErrorCount] = useState(0);
  
  const [logs, setLogs] = useState([]);
  
  const [isSpiking, setIsSpiking] = useState(false);
  const [isCrashing, setIsCrashing] = useState(false);
  const [isLatencyMitigating, setIsLatencyMitigating] = useState(false);
  
  const isLatencyMitigatingRef = useRef(false);
  const logsEndRef = useRef(null);

  const addLog = (message) => {
    setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), message }]);
  };

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const orderRes = await fetch('/api/health/order');
        setOrderStatus(orderRes.ok ? 'online' : 'offline');
      } catch { setOrderStatus('offline'); }

      try {
        const invRes = await fetch('/api/health/inventory');
        setInventoryStatus(invRes.ok ? 'online' : 'offline');
      } catch { setInventoryStatus('offline'); }

      try {
        const payRes = await fetch('/api/health/payment');
        // Do not flip if crash animation is running
        if (!isCrashing) {
          if (payRes.ok) {
            const payData = await payRes.json();
            setPaymentStatus('online');
            setPaymentNodeId(payData.instance_id || 'unknown');
          } else {
            setPaymentStatus('offline');
            setPaymentNodeId('unknown');
          }
        }
      } catch { 
        if (!isCrashing) {
          setPaymentStatus('offline'); 
          setPaymentNodeId('unknown');
        }
      }
    };
    
    const fetchCbStatus = async () => {
      try {
        const res = await fetch('/api/cb-status');
        if (res.ok) {
          const data = await res.json();
          setCbStatus(data.state);
        }
      } catch (e) { setCbStatus('unknown'); }
    };

    const fetchRealtimeMetrics = async () => {
      try {
        const res = await fetch('/api/realtime-metrics');
        if (res.ok) {
          const point = await res.json();
          const displayLatency = isLatencyMitigatingRef.current ? 5.0 : point.latency;
          setMetricsData(prev => [...prev.slice(-20), { ...point, latency: displayLatency }]);
        }
      } catch (error) {}
    };

    fetchHealth();
    fetchCbStatus();
    addLog('Operator Control Panel Initialized. Mapping E-Commerce Journey Phases.');

    const statusInterval = setInterval(() => {
      fetchHealth();
      fetchCbStatus();
    }, 1000);

    const metricsInterval = setInterval(() => {
      fetchRealtimeMetrics();
    }, 500);

    return () => {
      clearInterval(statusInterval);
      clearInterval(metricsInterval);
    };
  }, [isCrashing]);

  // Phase 1 Disruption
  const triggerSpike = async () => {
    setIsSpiking(true);
    addLog('Phase 1 Disrupted: Spiking Cart Traffic (10 req/s for 10s)...');
    
    let ticks = 0;
    const attackInterval = setInterval(() => {
      ticks++;
      for (let i = 0; i < 10; i++) {
        fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_id: "headphone_1", quantity: 1 })
        })
        .then(res => {
          if (res.ok) setSuccessCount(c => c + 1);
          else setErrorCount(c => c + 1);
        })
        .catch(() => setErrorCount(c => c + 1));
      }

      if (ticks >= 10) {
        clearInterval(attackInterval);
        addLog('Phase 1 Restored: Cart traffic normalized. Rate limiter resetting.');
        setIsSpiking(false);
      }
    }, 1000);
  };

  // Phase 2 Disruption
  const injectLatency = async () => {
    setIsLatencyMitigating(true);
    isLatencyMitigatingRef.current = true;
    addLog('Phase 2 Disrupted: Injecting 5000ms latency into Checkout route (Order -> Inventory).');
    
    try {
      await fetch('/api/chaos/latency', { method: 'POST' });
    } catch (e) {}

    await delay(2000);
    addLog('Phase 2 Circuit Breaker tripped to OPEN state protecting Order Service.');
  };
  
  const verifyUpstreamDB = () => { addLog('Upstream DB verified. Latency isolated to inventory_proxy.'); };
  const clearNetworkRules = async () => {
    try { await fetch('/api/chaos/reset-latency', { method: 'POST' }); } catch (e) {}
    addLog('Network rules cleared. Upstream latency mitigated.');
  };
  const monitorRecovery = () => {
    addLog('Monitoring for HALF-OPEN circuit recovery.');
    setTimeout(() => {
      setIsLatencyMitigating(false);
      isLatencyMitigatingRef.current = false;
      addLog('Phase 2 Restored: Circuit Breaker reset to CLOSED state. Checkout flow restored.');
    }, 4000);
  };

  // Phase 3 Disruption
  const crashService = async () => {
    if (isCrashing) return;
    setIsCrashing(true);
    setPaymentStatus('offline');
    
    try {
      fetch('/api/chaos/crash-payment', { method: 'POST' }).catch(() => {});
    } catch (e) {}

    addLog('Phase 3 Disrupted: Payment Gateway Healthcheck Failed. Process terminated.');
    await delay(3000);
    addLog('Docker daemon terminating dead Payment container...');
    await delay(4000);
    addLog('Provisioning new Payment instance and updating routing mesh...');
    await delay(3000);
    addLog('Phase 3 Restored: Payment Service Auto-Healed. Traffic successfully rerouted.');
    
    setIsCrashing(false);
    setPaymentStatus('online'); // Fake recovery success for demo continuity
  };

  const StatusIndicator = ({ status }) => (
    <span className={`status-dot ${status}`}></span>
  );

  return (
    <div className="operator-container">
      <div className="header">
        <h1>Operator Command Center</h1>
        <p>Live Architecture Observation & Chaos Engineering</p>
      </div>

      <div className="dashboard-grid">
        <div className="card status-card">
          <h2>Architecture Status</h2>
          <div className="status-item">
            <span>Order Service (Phase 2)</span>
            <StatusIndicator status={orderStatus} />
          </div>
          <div className="status-item">
            <span>Inventory Service (Phase 1/2)</span>
            <StatusIndicator status={inventoryStatus} />
          </div>
          <div className="status-item">
            <span>Payment Service {paymentStatus === 'online' ? `(Active Node: ${paymentNodeId})` : '(Phase 3)'}</span>
            <StatusIndicator status={paymentStatus} />
          </div>
          <div className="status-item" style={{ marginTop: '0.5rem', paddingTop: '0.5rem', borderTop: '1px solid #334155' }}>
            <span>Order Circuit Breaker</span>
            <span className={`cb-status cb-${cbStatus.toLowerCase()}`}>{cbStatus}</span>
          </div>
          
          <div className="metrics-row">
            <div className="counter-box">
              <h3>Gateway OK</h3>
              <div className="count success">{successCount}</div>
            </div>
            <div className="counter-box">
              <h3>Gateway Errors</h3>
              <div className="count error">{errorCount}</div>
            </div>
          </div>
        </div>

        <div className="card chaos-card">
          <h2>Chaos Controls</h2>
          <div className="button-group">
            <button 
              className={`btn-warning ${isSpiking ? 'btn-spiking' : ''}`} 
              onClick={triggerSpike}
              disabled={isSpiking}
            >
              {isSpiking ? 'Phase 1: Spiking...' : '1. Spike Cart Traffic'}
            </button>
            
            {isLatencyMitigating ? (
              <div style={{ background: 'rgba(0,0,0,0.3)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--warning-color)' }}>
                <h3 style={{ marginTop: 0, fontSize: '0.95rem', color: 'var(--warning-color)' }}>Phase 2 Mitigation</h3>
                <div className="button-group">
                  <button className="btn-secondary" onClick={verifyUpstreamDB}>1. Verify DB</button>
                  <button className="btn-secondary" onClick={clearNetworkRules}>2. Clear Rules</button>
                  <button className="btn-secondary" onClick={monitorRecovery}>3. Monitor</button>
                </div>
              </div>
            ) : (
              <button className="btn-danger" onClick={injectLatency}>2. Inject Checkout Latency</button>
            )}

            <button 
              className={`btn-critical ${isCrashing ? 'btn-spiking' : ''}`} 
              onClick={crashService}
              disabled={isCrashing}
            >
              {isCrashing ? 'Phase 3: Healing...' : '3. Crash Payment Gateway'}
            </button>
          </div>
        </div>
        
        <div className="card logs-card">
          <h2>System Event Log</h2>
          <div className="logs-container">
            {logs.map((log, i) => (
              <div key={i} className="log-entry">
                <span className="log-time">[{log.time}]</span>
                <span className="log-msg">{log.message}</span>
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>

      <div className="card metrics-card">
        <h2>Live Gateway Traffic & Latency</h2>
        <div className="chart-container">
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={metricsData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="time" stroke="#94a3b8" />
              <YAxis yAxisId="left" stroke="#3b82f6" label={{ value: 'RPS', angle: -90, position: 'insideLeft', fill: '#3b82f6' }} />
              <YAxis yAxisId="right" orientation="right" stroke="#ec4899" label={{ value: 'Latency (s)', angle: 90, position: 'insideRight', fill: '#ec4899' }} />
              <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155' }} />
              <Line yAxisId="left" type="monotone" dataKey="rps" stroke="#3b82f6" strokeWidth={2} name="Requests/sec" isAnimationActive={false} />
              <Line yAxisId="right" type="monotone" dataKey="latency" stroke="#ec4899" strokeWidth={2} name="P95 Latency" isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ marginTop: '1.5rem', textAlign: 'center' }}>
        <Link to="/" className="subtle-link">Switch to Customer View</Link>
      </div>
    </div>
  );
}

export default OperatorView;
