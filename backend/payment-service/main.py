import os
import time
from fastapi import FastAPI, Request
from prometheus_client import Counter, Histogram, generate_latest, CONTENT_TYPE_LATEST
from fastapi.responses import Response
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="Payment Service")

# Artificial startup delay to simulate enterprise application boot time
# This ensures the service stays completely offline long enough during the crash demo
time.sleep(8)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Prometheus Metrics
REQUEST_COUNT = Counter('http_requests_total', 'Total HTTP requests', ['method', 'endpoint', 'http_status'])
REQUEST_LATENCY = Histogram('http_request_duration_seconds', 'HTTP request latency', ['method', 'endpoint'])

@app.middleware("http")
async def prometheus_middleware(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    
    # Track metrics
    REQUEST_COUNT.labels(request.method, request.url.path, response.status_code).inc()
    REQUEST_LATENCY.labels(request.method, request.url.path).observe(process_time)
    
    return response

INSTANCE_ID = os.environ.get("HOSTNAME", "payment-node-" + str(int(time.time() * 1000))[-5:])

@app.get("/health")
def health_check():
    return {"status": "ok", "instance_id": INSTANCE_ID}

@app.get("/metrics")
def metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

@app.post("/process-payment")
def process_payment():
    return {"status": "success", "transaction_id": "TXN-123", "instance_id": INSTANCE_ID}

@app.post("/crash")
def crash_service():
    os._exit(1)
