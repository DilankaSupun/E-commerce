import express from 'express';
import path from 'path';
import axios from 'axios';
import rateLimit from 'express-rate-limit';
import promClient from 'prom-client';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const ORDER_SERVICE_URL = process.env.ORDER_SERVICE_URL || 'http://order-service:8000';
const PAYMENT_SERVICE_URL = process.env.PAYMENT_SERVICE_URL || 'http://payment-service:8003';

// Real-time counter for the Operator graph
let reqCount = 0;
let lastSecReq = 0;
let totalLatencyMs = 0;
let lastSecLatency = 0.05; // Base mock latency

setInterval(() => {
  lastSecReq = reqCount;
  if (reqCount > 0) {
    lastSecLatency = (totalLatencyMs / reqCount) / 1000; // in seconds
  } else {
    // Decay back to base latency if no traffic
    lastSecLatency = 0.05;
  }
  reqCount = 0;
  totalLatencyMs = 0;
}, 1000);

app.use(express.json());

// --- Prometheus Metrics Setup ---
const register = new promClient.Registry();
promClient.collectDefaultMetrics({ register });

// Custom metrics
const httpRequestDurationMicroseconds = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
});
register.registerMetric(httpRequestDurationMicroseconds);

const httpRequestCounter = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'code']
});
register.registerMetric(httpRequestCounter);

// Middleware to measure request duration and count
app.use((req, res, next) => {
  const end = httpRequestDurationMicroseconds.startTimer();
  res.on('finish', () => {
    // Only track API routes
    if (req.path.startsWith('/api/') || req.path === '/metrics') {
      end({ route: req.route ? req.route.path : req.path, code: res.statusCode, method: req.method });
      httpRequestCounter.inc({ route: req.route ? req.route.path : req.path, code: res.statusCode, method: req.method });
    }
  });
  next();
});

// Metrics endpoint
app.get('/metrics', async (req, res) => {
  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

// --- Rate Limiting Setup ---
// 5 requests per second max
const apiLimiter = rateLimit({
  windowMs: 10 * 1000, // 10 seconds
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    // If rate limit is exceeded, we still want to record the 429 response metric
    res.status(options.statusCode).json({ message: "Too many requests. Please try again later." });
  }
});

// Apply rate limiter to cart route to simulate spike in Phase 1
app.use('/api/cart', apiLimiter);

// --- API Routes ---
// Phase 1: Cart
app.post('/api/cart', (req, res) => {
  reqCount++; // Track for real-time graph
  res.json({ message: "Item added to cart successfully", cart_id: "cart_123" });
});

// Phase 2: Checkout
app.post('/api/checkout', async (req, res) => {
  reqCount++; // Track for real-time graph
  const start = Date.now();
  try {
    const response = await axios.post(`${ORDER_SERVICE_URL}/checkout`, req.body);
    totalLatencyMs += (Date.now() - start);
    res.status(response.status).json(response.data);
  } catch (error) {
    totalLatencyMs += (Date.now() - start);
    if (error.response) {
      res.status(error.response.status).json(error.response.data);
    } else {
      res.status(503).json({ error: "Order Service Offline. Checkout Failed." });
    }
  }
});

// Phase 3: Payment
app.post('/api/pay', async (req, res) => {
  reqCount++;
  try {
    const response = await axios.post(`${PAYMENT_SERVICE_URL}/process-payment`, req.body);
    res.status(response.status).json(response.data);
  } catch (error) {
    return res.status(503).json({ error: "Payment Gateway Offline" });
  }
});

// --- Chaos Engineering & Operator Routes ---

app.post('/api/chaos/latency', async (req, res) => {
  try {
    await axios.post('http://toxiproxy:8474/proxies/inventory_proxy/toxics', {
      name: "latency_toxic",
      type: "latency",
      stream: "downstream",
      toxicity: 1.0,
      attributes: { latency: 5000, jitter: 0 }
    });
    res.json({ message: "Latency injected successfully" });
  } catch (error) {
    if (error.response && error.response.status === 409) {
      res.json({ message: "Latency already injected" });
    } else {
      res.status(500).json({ error: "Failed to inject latency" });
    }
  }
});

app.post('/api/chaos/reset-latency', async (req, res) => {
  try {
    await axios.delete('http://toxiproxy:8474/proxies/inventory_proxy/toxics/latency_toxic');
    res.json({ message: "Latency removed successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to remove latency or it was not found" });
  }
});

app.post('/api/chaos/crash-order', async (req, res) => {
  try {
    // Fire and forget since the server will crash and not return a proper response
    axios.post(`${ORDER_SERVICE_URL}/crash`).catch(() => {});
    res.json({ message: "Crash signal sent to Order Service" });
  } catch (error) {
    res.status(500).json({ error: "Failed to send crash signal" });
  }
});

app.post('/api/chaos/crash-payment', async (req, res) => {
  try {
    // Fire and forget
    axios.post(`${PAYMENT_SERVICE_URL}/crash`).catch(() => {});
    res.json({ message: "Crash signal sent to Payment Service" });
  } catch (error) {
    res.status(500).json({ error: "Failed to send crash signal to Payment Service" });
  }
});

// Health proxies to bypass CORS
app.get('/api/health/order', async (req, res) => {
  try {
    await axios.get(`${ORDER_SERVICE_URL}/health`, { timeout: 2000 });
    res.json({ status: 'ok' });
  } catch (error) {
    res.status(503).json({ status: 'error' });
  }
});

app.get('/api/cb-status', async (req, res) => {
  try {
    const cbRes = await axios.get(`${ORDER_SERVICE_URL}/cb-status`, { timeout: 2000 });
    res.json(cbRes.data);
  } catch (error) {
    res.status(503).json({ state: 'unknown' });
  }
});

app.get('/api/health/inventory', async (req, res) => {
  try {
    // Proxy to inventory service as specified by user
    await axios.get(`http://inventory-service:8001/health`, { timeout: 2000 });
    res.json({ status: 'ok' });
  } catch (error) {
    res.status(503).json({ status: 'error' });
  }
});

app.get('/api/health/payment', async (req, res) => {
  try {
    const payRes = await axios.get(`${PAYMENT_SERVICE_URL}/health`, { timeout: 2000 });
    res.json({ status: 'ok', instance_id: payRes.data.instance_id || 'node-unknown' });
  } catch (error) {
    res.status(503).json({ status: 'error' });
  }
});

// Simplified metrics for Recharts
// (Kept for compatibility, though OperatorView now uses local state for the graph)
app.get('/api/metrics/simplified', async (req, res) => {
  try {
    const rateQuery = await axios.get('http://prometheus:19090/api/v1/query', {
      params: { query: 'sum(rate(http_requests_total{job="frontend", route="/api/checkout"}[1m]))' }
    });
    const latencyQuery = await axios.get('http://prometheus:19090/api/v1/query', {
      params: { query: 'histogram_quantile(0.95, sum(rate(http_request_duration_seconds_bucket{job="order-service", endpoint="/checkout"}[1m])) by (le))' }
    });

    const rateResult = rateQuery.data?.data?.result;
    const latencyResult = latencyQuery.data?.data?.result;

    const rps = (rateResult && rateResult.length > 0 && rateResult[0].value) ? rateResult[0].value[1] : 0;
    const latency = (latencyResult && latencyResult.length > 0 && latencyResult[0].value) ? latencyResult[0].value[1] : 0;
    
    res.json({
      time: new Date().toLocaleTimeString(),
      rps: parseFloat(rps).toFixed(2),
      latency: isNaN(latency) || latency === null ? 0 : parseFloat(latency).toFixed(3)
    });
  } catch (error) {
    res.json({ 
      time: new Date().toLocaleTimeString(), 
      rps: 0, 
      latency: 0 
    });
  }
});

// Fast real-time endpoint for the Operator dashboard graph
app.get('/api/realtime-metrics', (req, res) => {
  res.json({
    time: new Date().toLocaleTimeString(),
    rps: lastSecReq,
    latency: lastSecLatency.toFixed(3)
  });
});

// --- Static File Serving ---
// Serve the static files from the React app
app.use(express.static(path.join(__dirname, 'dist')));

// Handles any requests that don't match the ones above
app.use((req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Frontend API Gateway running on port ${PORT}`);
});
