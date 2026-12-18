# Does Rust Make More Sense When AI Writes the Code? A Python Developer’s Experiment

I changed a SQL query and now I have €109.57 more on my dashboard. Easy, isn't it?

There's only one small problem. The payment was declined.

I normally use Python when I need to build an API with a PostgreSQL database and a frontend. I like Python and I'm quite productive with it. So why use Rust?

Nowadays everybody is talking about Rust. I like the idea of a fast backend that uses little memory. But learning Rust takes time, especially if, like me, you normally work with Python.

Now we delegate part of the code generation to AI. The agent can write the code, run `cargo check`, read the errors and try again. Maybe a strict compiler is a good thing when we work with AI.

So I decided to build a small PoC. I wanted to do something I normally do with Python, but this time with Rust.

![Gonzalo holds a declined €109.57 receipt beside the Pulse dashboard while cargo check reports success.](doc/pulse-cover.png)

## A payment simulator

I called the application Pulse. The backend generates fake payments and stores them in PostgreSQL. The frontend is a React application. It shows a graph with the last 60 seconds of activity and a list of recent payments.

![Pulse showing 4,446 transactions in the last minute and a declined €109.57 payment at Peak Gear](doc/overview.png)

Look at the second row. That's the €109.57 payment.

Let's open the application in two browser windows. If we click **Pause** in one window, the simulation stops in both. If we click **Resume** and close both windows, the backend continues generating payments.

How does it work? When we click **Pause**, React sends a `PUT` request to `/api/traffic` with `{"rate": 0}`. Axum saves the value in PostgreSQL.

Every second a Tokio task reads this value. If it's greater than zero, the simulator can generate a new batch of payments. Then PostgreSQL prepares a JSON object with the data for the graph and the last 50 payments. I'll call this object a snapshot.

```mermaid
flowchart TD
    P[PUT /api/traffic] -->|Update rate| DB[(PostgreSQL)]
    T[Tokio task] -->|Insert batch| DB
    DB -->|JSON snapshot| T
    T -->|After commit| W[Tokio watch]
    W --> E[GET /api/events]
    E -->|SSE| A[React in browser A]
    E -->|SSE| B[React in browser B]
```

## Why do I need `clone()`?

In the [Rust backend](back/src/main.rs) I use a connection pool for PostgreSQL and a channel to send the latest snapshot to the HTTP handlers.

```rust
#[derive(Clone)]
struct App {
    pool: PgPool,
    feed: watch::Receiver<String>,
}
```

First I create the channel with the initial snapshot. Then I start the simulator and configure the routes with Axum.

```rust
let (sender, feed) = watch::channel(step(&pool).await?);
let app = App { pool, feed };
tokio::spawn(simulate(app.clone(), sender));
let router = Router::new()
    .route("/api/health", get(health))
    .route("/api/events", get(events))
    .route("/api/traffic", put(traffic))
    .with_state(app);
```

As a Python developer, the first thing I wanted to know was what happens if I remove `clone()`. So I removed it and ran `cargo check`.

```text
error[E0382]: use of moved value: `app`
   --> src/main.rs:157:21
    |
152 |     tokio::spawn(simulate(app, sender));
    |                           --- value moved here
...
157 |         .with_state(app);
    |                     ^^^ value used here after move
```

Without `clone()`, `simulate` takes ownership of `app`. When I try to use `app` again in `with_state`, the compiler gives me an error. It even tells me to add `clone()` again.

OK, but what happens when I clone `app`? Do I also create a new pool of database connections?

No. With [SQLx](https://docs.rs/sqlx/0.8.6/sqlx/struct.Pool.html) both copies use the same pool. We also have two receivers for the same channel.

The agent can easily fix this error. For me the important part is to understand what I'm copying.

## What happens if the browser misses an update?

Imagine we receive the graph at 10:40:23. We miss the next update and receive a new one at 10:40:25.

Do we need to ask the server for the missing data? In this case, no. Each update contains the last 60 seconds, so we already have the data for 10:40:24.

That's why I use a [Tokio watch channel](https://docs.rs/tokio/latest/tokio/sync/watch/). It only keeps the last value. After the database commit, the simulator updates the channel. Axum sends the data to the browsers using Server-Sent Events (SSE).

```rust
async fn events(State(app): State<App>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    Sse::new(WatchStream::new(app.feed).map(|data| Ok(Event::default().data(data))))
        .keep_alive(KeepAlive::default())
}
```

In [React](front/src/main.tsx) we only need an `EventSource` to receive the updates.

```tsx
useEffect(() => {
  const source = new EventSource("/api/events");
  source.onmessage = (e) => {
    const data: Feed | null = JSON.parse(e.data);
    connect(!!data);
    if (data) {
      set(data);
      if (data.rate) select(data.rate);
    }
  };
  source.onerror = () => connect(false);
  return () => source.close();
}, []);
```

One small detail. I use `proxy_buffering off;` in [Nginx](front/nginx.conf) so it sends each update to the browser immediately.

## What happens if I start two instances of the API?

Now we have two simulators. If both insert payments every second, we have a very easy way to increase sales.

Both instances use the same PostgreSQL database. We can use a [PostgreSQL advisory lock](https://www.postgresql.org/docs/17/functions-admin.html#FUNCTIONS-ADVISORY-LOCKS) and check when we inserted the last batch.

```sql
SELECT pg_advisory_xact_lock(827341);

SELECT floor(extract(epoch from clock_timestamp()))::bigint, max(tick)
FROM payments;
```

The first instance gets the lock. The second one waits. When the second instance gets the lock, it compares the current time in PostgreSQL with `max(tick)`, the time of the last batch.

```mermaid
sequenceDiagram
    participant A as API A
    participant PG as PostgreSQL
    participant B as API B
    A->>PG: Acquire lock
    B->>PG: Request the same lock
    Note over B,PG: B waits
    A->>PG: Insert batch for second 25 and read snapshot
    A->>PG: Commit
    PG-->>B: Lock granted
    B->>PG: Read clock and latest tick
    PG-->>B: Both are 25
    B->>PG: Read snapshot and commit without inserting
```

Why do we need both checks? The lock makes the second instance wait. Without the time check, it could still insert another batch for the same second.

Each instance still prepares its own snapshot while it has the lock. If I needed more API instances, I would move the simulator to a separate worker.

## Let's test it with 20 clients

I created a [small script](scripts/observe.mjs) that opens 20 connections to `/api/events`. Every second it compares the number of payments each client receives. I selected **Up to 100/s** in the application and ran the script.

```text
$ make observe
{
  clients: 20,
  samplesPerClient: 11,
  matchingSeconds: 11,
  clientsWithGaps: 0,
  paymentsInMatchingSeconds: 763
}
```

In 11 seconds the simulator generated 763 payments. All 20 clients agreed on the number of payments for each second. So far, so good.

We can also select **Up to 1,000/s**. This number is the maximum size of a batch. It tells us nothing about how many HTTP requests per second the API can handle. I haven't compared CPU or memory usage with Python yet.

## And the €109.57?

The script checks how many payments we have. It doesn't check the total amount.

Let's use the six payments in the screenshot and do a little test with PostgreSQL. I store the amounts in cents.

```sql
WITH payments(cents, approved) AS (
    VALUES (803, true), (10957, false), (34796, true),
           (1879, true), (31584, true), (34982, true)
)
SELECT count(*) AS total,
       count(*) FILTER (WHERE approved) AS approved,
       coalesce(sum(cents) FILTER (WHERE approved), 0) AS volume,
       sum(cents) AS unfiltered
FROM payments;
```

```text
 total | approved | volume | unfiltered
-------+----------+--------+------------
     6 |        5 | 104044 |     115001
```

We have six transactions. Five were approved. If we add only the approved payments, we get €1,040.44. If we add all six, we get €1,150.01. The difference is the €109.57 from the second row.

I removed `FILTER (WHERE approved)` from the sum in [the SQL query](back/src/snapshot.sql) and ran `cargo check` again. No errors, of course. How can the compiler know if I want to include declined payments?

Now I know what to ask the agent to test. With these six payments I expect six transactions, five approvals and a total of €1,040.44.

## Would I use Rust again?

I don't know. I still feel more comfortable with Python.

But there's one thing I liked about using Rust with AI. The agent can run `cargo check` and use the compiler errors to fix its own code.

It's funny. When I write the code, I think the Rust compiler is too strict. But when AI writes it, I think we could be a bit stricter.

I have very high standards when someone else does the work.
