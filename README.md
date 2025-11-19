## Order Execution Engine

Backend Task 2 implementation focused on **market orders** with mocked Raydium/Meteora routing, BullMQ queueing, and Fastify WebSocket streaming.

### Why Market Orders?
- Market orders showcase the full routing/settlement lifecycle without waiting for external price triggers.
- The same engine can support limit/sniper orders by adding price-condition evaluators ahead of queue submission while reusing the routing, worker, and WebSocket infrastructure.

### Extending To Other Order Types
- **Limit:** gate `submitOrder` with a price watcher (Redis pub/sub or scheduled job) that enqueues when target price hits.
- **Sniper:** feed launch events (webhook or cron) into the same queue; orders remain pending until the event fires, then reuse current execution path.

## Architecture
- **Fastify + WebSocket:** Single `/api/orders/execute` endpoint handles POST (submit) and GET (WebSocket upgrade) for streaming status changes.
- **DEX Router:** Mock Raydium/Meteora clients provide quotes with realistic 2–3s network delays/variance. Router normalizes SOL ↔ WSOL pairs for DEX compatibility, compares price/liquidity per side, logs alternatives, and passes the decision to the processor.
- **Queue & Concurrency:** BullMQ + Redis queue named `order-execution`, capped at 10 concurrent workers and 3 exponential retries, sustaining 100+ orders/minute.
- **Persistence:** PostgreSQL repository (with automated schema bootstrap) stores histories; falls back to an in-memory store when `DATABASE_URL` is absent. Redis tracks active orders via BullMQ.
- **Event Bus & WebSocket Fan-out:** Status changes emit through `orderEvents`, and `WebsocketRegistry` fans updates to every subscribed socket.

## Setup
1. **Dependencies**
   ```bash
   npm install
   ```
2. **Environment**
   Create `.env`:
   ```bash
   PORT=3000
   REDIS_URL=redis://localhost:6379
   DATABASE_URL=postgres://user:pass@localhost:5432/eterna
   ORDER_QUEUE_NAME=order-execution
   MAX_CONCURRENT_ORDERS=10
   MAX_ORDERS_PER_MINUTE=100
   ```
   When `DATABASE_URL` is omitted the app switches to the in-memory repository (handy for local demos/tests).
3. **Database bootstrap**
   Tables are auto-created on first boot. For manual control, run any preferred migration tool after inspecting `PgOrderRepository.init`.
4. **Run**
   ```bash
   npm run dev        # tsx watch mode
   npm run build && npm start   # production
   ```

## API Usage
1. **Submit order**
   ```
   POST /api/orders/execute
   {
     "customerId": "demo",
     "baseSymbol": "SOL",
     "quoteSymbol": "USDC",
     "amount": 1.5,
     "side": "buy",
     "slippageBps": 40
   }
   ```
   → `{ "orderId": "..." }`
2. **Subscribe to status updates**
   - Connect via WebSocket: `GET ws://<host>/api/orders/execute?orderId=<id>`.
   - Stream emits `pending → routing → building → submitted → confirmed/failed` JSON payloads.

Quotes are fetched from both pools, best venue chosen, and mock settlement returns execution price + `txHash`.

## Testing & Tooling
- `npm test` runs **Vitest** suite (10 unit tests covering router selection, queue submission, WebSocket fan-out, and error handling) plus coverage.
- `docs/postman_collection.json` contains ready-made REST + WebSocket requests for Postman/Insomnia.

## Deployment & Demo
- **Deployment URL:** _Not yet deployed; run locally via the setup steps above._
- **Demo Video:** _Pending recording — capture WebSocket + queue flow once hosted._

## Project Structure
```
src/
  config/        # env helpers
  db/            # PostgreSQL bootstrap
  events/        # shared event bus
  queue/         # BullMQ worker
  repositories/  # Postgres + in-memory implementations
  routes/        # Fastify routes
  services/      # Order service + DEX router
  websocket/     # live status fan-out
tests/           # Vitest specs (>=10)
docs/            # Postman collection
```

## Future Improvements
- Swap mock DEX clients with real Raydium/Meteora SDK calls on devnet.
- Persist active-order state in Redis hashes (includes retry counters + failure RCA).
- Add Prometheus/Grafana metrics for throughput, retry rate, and per-venue slippage.

