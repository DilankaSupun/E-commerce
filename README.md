# E-Commerce Resilience & Observability Demo

## System Purpose
A local microservices architecture to demonstrate Enterprise Resilience and Observability patterns. The system simulates an e-commerce checkout flow.

## Tech Stack & Architecture
- **Frontend:** Node.js/React. Serves the UI and acts as the API Gateway.
- **Order Service:** Python (FastAPI). Handles checkout requests.
- **Inventory Service:** Python (FastAPI). Called by the Order Service to verify stock.
- **Payment Service:** Python (FastAPI). Handles payment processing.
- **Toxiproxy:** Acts as a middleman between Order Service and Inventory Service to inject artificial latency and network failures.
- **Observability:** Prometheus (for scraping metrics) and Grafana (for dashboards).
- **Infrastructure:** Everything runs locally via `docker-compose.yml`.

## Getting Started

### Prerequisites
- Docker
- Docker Compose

### Running Locally
1. Clone the repository.
2. In the root directory, run:
   ```bash
   docker-compose up --build
   ```
3. The services will start up. Check the terminal output for port mappings and access the Frontend UI in your browser.

## Resilience Mechanisms
1. **Rate Limiting:** Implemented on the Frontend API route. Rejects traffic with HTTP 429 when requests exceed the defined limit.
2. **Circuit Breaker:** Implemented in the Order Service to trip to OPEN state if the Inventory Service takes too long or returns 500 errors.
3. **Self-Healing/Health Checks:** Python services expose `/health` endpoints. Docker uses `healthcheck` policies to automatically restart crashed containers.

## Observability Mechanisms
- All services expose a `/metrics` endpoint using standard Prometheus client libraries.
- Metrics track: HTTP request counts, HTTP response codes (200, 429, 500, 503), and request latency.

## Scenarios
1. **The Spike:** Bombard the Frontend to trigger Rate Limiting.
2. **The Outage:** Use Toxiproxy to add latency to the Inventory Service to trigger the Circuit Breaker in the Order Service.
3. **The Crash:** Manually kill the Order Service container and watch Docker Compose automatically restart it based on health checks.
