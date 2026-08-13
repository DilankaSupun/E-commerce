# Project Context: Resilience & Observability Demo

## System Purpose
We are building a local microservices architecture to demonstrate Enterprise Resilience and Observability patterns. The system simulates an e-commerce checkout flow.

## Tech Stack & Architecture
- **Frontend:** Node.js/React. Serves the UI and acts as the API Gateway.
- **Order Service:** Python (FastAPI). Handles checkout requests.
- **Inventory Service:** Python (FastAPI). Called by the Order Service to verify stock.
- **Toxiproxy:** Acts as a middleman between Order Service and Inventory Service to inject artificial latency and network failures.
- **Observability:** Prometheus (for scraping metrics) and Grafana (for dashboards).
- **Infrastructure:** Everything must run locally via `docker-compose.yml`.

## Required Resilience Mechanisms (Mandatory)
1. **Rate Limiting:** Implemented on the Frontend API route. Must reject traffic with HTTP 429 when requests exceed 5 per second.
2. **Circuit Breaker:** Implemented in the Order Service (using `pybreaker`). Must trip to OPEN state if the Inventory Service takes longer than 2 seconds or returns 500 errors.
3. **Self-Healing/Health Checks:** Both Python services must expose a `/health` endpoint. The `docker-compose.yml` must use `healthcheck` and `restart: always` policies to simulate Kubernetes-style self-healing if a container crashes.

## Required Observability Mechanisms (Mandatory)
- All services must expose a `/metrics` endpoint using standard Prometheus client libraries.
- Metrics must track: HTTP request counts, HTTP response codes (200, 429, 500, 503), and request latency.

## The 3 Failure Scenarios We Will Test
1. **The Spike:** We will bombard the Frontend to trigger Rate Limiting.
2. **The Outage:** We will use Toxiproxy to add 5000ms latency to the Inventory Service to trigger the Circuit Breaker in the Order Service.
3. **The Crash:** We will manually kill the Order Service container and watch Docker Compose automatically restart it based on health checks.