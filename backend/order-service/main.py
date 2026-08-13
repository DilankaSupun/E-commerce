import os
import time
import requests
import pybreaker
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import Response
from prometheus_client import Counter, Histogram, generate_latest, CONTENT_TYPE_LATEST
from pydantic import BaseModel

app = FastAPI(title="Order Service")

from fastapi.middleware.cors import CORSMiddleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

INVENTORY_URL = os.getenv("INVENTORY_URL", "http://toxiproxy:8002/verify-stock")

# Circuit Breaker: Trip if 5 failures occur. Timeout handled by requests.
# The requirements say: trip to OPEN if Inventory takes > 2s or returns 500 errors.
inventory_breaker = pybreaker.CircuitBreaker(
    fail_max=3, 
    reset_timeout=20
)

# Prometheus Metrics
REQUEST_COUNT = Counter('http_requests_total', 'Total HTTP requests', ['method', 'endpoint', 'http_status'])
REQUEST_LATENCY = Histogram('http_request_duration_seconds', 'HTTP request latency', ['method', 'endpoint'])

class CheckoutRequest(BaseModel):
    item_id: str
    quantity: int

@app.middleware("http")
async def prometheus_middleware(request: Request, call_next):
    start_time = time.time()
    response = await call_next(request)
    process_time = time.time() - start_time
    
    # Track metrics
    REQUEST_COUNT.labels(request.method, request.url.path, response.status_code).inc()
    REQUEST_LATENCY.labels(request.method, request.url.path).observe(process_time)
    
    return response

@app.get("/health")
def health_check():
    return {"status": "ok"}

@app.post("/crash")
def crash_service():
    # Intentionally crash the service to test self-healing
    os._exit(1)

@app.get("/metrics")
def metrics():
    return Response(generate_latest(), media_type=CONTENT_TYPE_LATEST)

@app.get("/cb-status")
def get_cb_status():
    try:
        return {"state": inventory_breaker.state.name.lower()}
    except Exception:
        return {"state": "unknown"}

@inventory_breaker
def call_inventory(item_id: str, quantity: int):
    try:
        response = requests.post(
            INVENTORY_URL, 
            json={"item_id": item_id, "quantity": quantity},
            timeout=2.0 # 2 seconds timeout as required
        )
        response.raise_for_status() # Raises an error for 4xx/5xx responses
        return response.json()
    except requests.exceptions.RequestException as e:
        # Pybreaker will see this exception and count it as a failure
        raise e

@app.post("/checkout")
def checkout(request: CheckoutRequest):
    try:
        inventory_response = call_inventory(request.item_id, request.quantity)
        if inventory_response.get("available"):
            return {"status": "success", "message": "Checkout completed successfully"}
        else:
            raise HTTPException(status_code=400, detail="Item out of stock")
            
    except pybreaker.CircuitBreakerError:
        raise HTTPException(status_code=503, detail="Inventory service is currently unavailable. Circuit breaker is OPEN.")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to communicate with inventory: {str(e)}")
