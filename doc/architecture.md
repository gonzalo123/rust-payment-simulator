# How Pulse works

Nginx serves the compiled UI and proxies `/api/` to Axum. Both use the same
origin. Nginx disables proxy buffering so browser EventSource clients receive
updates as soon as the server emits them.

## One batch per second

A Tokio task starts a SQLx transaction and reads the traffic limit from the
single-row `settings` table. A
PostgreSQL advisory lock serializes writers. The database clock supplies the
second, and the most recent stored second prevents duplicate batches. An empty
database gets 59 historical batches and the current batch on startup.

Rust generates a varying number of payments up to the configured ceiling and
binds them into one multi-row insert. Amounts use integer euro cents.
The task deletes data older than the five-minute retention window, groups the
last minute by second and selects the 50 newest rows. After commit, a Tokio
watch channel shares the latest serialized snapshot with all subscribers.
A slow subscriber can skip intermediate snapshots. Each update contains
everything needed to redraw the dashboard.

Pausing freezes the displayed time and suspends inserts and cleanup. Resuming
uses wall time, so elapsed seconds have zero payments. The limit is stored in
PostgreSQL, so it survives restarts and is shared by every API replica. Each
replica runs the loop, but the advisory lock and the stored tick ensure only
one inserts each second. To scale generation independently, move it to a
dedicated worker.

## HTTP API

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/health` | 200 when PostgreSQL and the last snapshot are available, otherwise 503 |
| GET | `/api/events` | SSE with the current snapshot and subsequent updates |
| PUT | `/api/traffic` | JSON body such as `{"rate":100}`. Accepts 0, 10, 100 or 1000. Returns 204 or 422 for an unsupported rate. |

Each event carries `rate`, `series` and `payments`. A failed database update emits
JSON null. The UI keeps the last successful data and shows that it is waiting.
EventSource reconnects after transport errors.

## Evaluating the backend

Run `make observe` at each traffic limit. The probe collects 11 ticks per
connection, counts matching seconds across clients and checks for gaps.
Compare memory, CPU and update continuity at equal limits and client counts.
For a Flask comparison, keep the same schema, query, payload, hardware and
client workload. The probe alone cannot establish relative performance.
