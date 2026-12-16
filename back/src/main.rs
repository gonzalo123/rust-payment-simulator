use axum::{
    Json, Router,
    extract::State,
    http::StatusCode,
    response::sse::{Event, KeepAlive, Sse},
    routing::{get, put},
};
use futures_util::{Stream, StreamExt};
use rand::Rng;
use sqlx::{PgPool, Postgres, QueryBuilder, postgres::PgConnectOptions};
use std::{convert::Infallible, env, time::Duration};
use tokio::sync::watch;
use tokio_stream::wrappers::WatchStream;

#[derive(Clone)]
struct App {
    pool: PgPool,
    feed: watch::Receiver<String>,
}

const MERCHANTS: [&str; 7] = [
    "Orbit Studio",
    "Bolt Supply",
    "Bloom Market",
    "Peak Gear",
    "Lunar Coffee",
    "Arc Labs",
    "Wave Travel",
];

fn batch(tick: i64, rate: u32) -> QueryBuilder<'static, Postgres> {
    let mut rng = rand::rng();
    let intensity = 0.76 + 0.12 * (tick as f64 / 4.).sin() + rng.random_range(-0.11..0.11);
    let count = (rate as f64 * intensity).round() as u32;
    let mut query =
        QueryBuilder::new("INSERT INTO payments (tick,merchant,method,cents,approved) ");
    query.push_values(0..count, |mut row, _| {
        let method = match rng.random_range(0..100) {
            0..=54 => "Card",
            55..=84 => "Wallet",
            _ => "Transfer",
        };
        row.push_bind(tick)
            .push_bind(MERCHANTS[rng.random_range(0..MERCHANTS.len())])
            .push_bind(method)
            .push_bind(rng.random_range(150..35000i32))
            .push_bind(rng.random_bool(0.965));
    });
    query
}

async fn step(pool: &PgPool) -> sqlx::Result<String> {
    let mut tx = pool.begin().await?;
    sqlx::query("SELECT pg_advisory_xact_lock(827341)")
        .execute(&mut *tx)
        .await?;
    let rate = sqlx::query_scalar::<_, i32>("SELECT rate FROM settings")
        .fetch_one(&mut *tx)
        .await? as u32;
    let (now, last): (i64, Option<i64>) = sqlx::query_as(
        "SELECT floor(extract(epoch from clock_timestamp()))::bigint,max(tick) FROM payments",
    )
    .fetch_one(&mut *tx)
    .await?;
    let tick = if rate == 0 { last.unwrap_or(now) } else { now };
    if last.is_none() {
        for t in now - 59..now {
            batch(t, 100).build().execute(&mut *tx).await?;
        }
    }
    if rate > 0 && last != Some(now) {
        batch(now, rate).build().execute(&mut *tx).await?;
        sqlx::query("DELETE FROM payments WHERE tick <= $1")
            .bind(now - 300)
            .execute(&mut *tx)
            .await?;
    }
    let snapshot: serde_json::Value = sqlx::query_scalar(include_str!("snapshot.sql"))
        .bind(tick)
        .bind(rate as i32)
        .fetch_one(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok(snapshot.to_string())
}

async fn simulate(app: App, sender: watch::Sender<String>) {
    let mut timer = tokio::time::interval(Duration::from_secs(1));
    timer.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
    loop {
        timer.tick().await;
        match step(&app.pool).await {
            Ok(data) => {
                sender.send_replace(data);
            }
            Err(error) => {
                eprintln!("Simulation failed: {error}");
                sender.send_replace(String::from("null"));
            }
        }
    }
}

async fn events(State(app): State<App>) -> Sse<impl Stream<Item = Result<Event, Infallible>>> {
    Sse::new(WatchStream::new(app.feed).map(|data| Ok(Event::default().data(data))))
        .keep_alive(KeepAlive::default())
}

#[derive(serde::Deserialize)]
struct Traffic {
    rate: u32,
}
fn allowed(rate: u32) -> bool {
    matches!(rate, 0 | 10 | 100 | 1000)
}
async fn traffic(State(app): State<App>, Json(input): Json<Traffic>) -> StatusCode {
    if !allowed(input.rate) {
        return StatusCode::UNPROCESSABLE_ENTITY;
    }
    match sqlx::query("UPDATE settings SET rate = $1")
        .bind(input.rate as i32)
        .execute(&app.pool)
        .await
    {
        Ok(_) => StatusCode::NO_CONTENT,
        Err(error) => {
            eprintln!("Traffic update failed: {error}");
            StatusCode::INTERNAL_SERVER_ERROR
        }
    }
}
async fn health(State(app): State<App>) -> StatusCode {
    if app.feed.borrow().as_str() != "null"
        && sqlx::query("SELECT 1").execute(&app.pool).await.is_ok()
    {
        StatusCode::OK
    } else {
        StatusCode::SERVICE_UNAVAILABLE
    }
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let mut options = env::var("DATABASE_URL")?.parse::<PgConnectOptions>()?;
    if let Ok(path) = env::var("DB_PASSWORD_FILE") {
        options = options.password(std::fs::read_to_string(path)?.trim_end());
    }
    let pool = PgPool::connect_with(options).await?;
    sqlx::migrate!().run(&pool).await?;
    let (sender, feed) = watch::channel(step(&pool).await?);
    let app = App { pool, feed };
    tokio::spawn(simulate(app.clone(), sender));
    let router = Router::new()
        .route("/api/health", get(health))
        .route("/api/events", get(events))
        .route("/api/traffic", put(traffic))
        .with_state(app);
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await?;
    axum::serve(listener, router).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn restricts_rate() {
        for rate in [0, 10, 100, 1000, 1001] {
            assert_eq!(allowed(rate), rate != 1001);
        }
    }
    #[tokio::test]
    #[ignore = "requires a disposable TEST_DATABASE_URL"]
    async fn postgres_snapshot() {
        let pool = PgPool::connect(&env::var("TEST_DATABASE_URL").unwrap())
            .await
            .unwrap();
        sqlx::migrate!().run(&pool).await.unwrap();
        let app = App {
            pool: pool.clone(),
            feed: watch::channel(String::new()).1,
        };
        let set = |rate| traffic(State(app.clone()), Json(Traffic { rate }));
        assert_eq!(set(100).await, StatusCode::NO_CONTENT);
        assert_eq!(set(1001).await, StatusCode::UNPROCESSABLE_ENTITY);
        let data = step(&pool).await.unwrap();
        let snapshot: serde_json::Value = serde_json::from_str(&data).unwrap();
        assert_eq!(snapshot["rate"], 100);
        assert_eq!(snapshot["series"].as_array().unwrap().len(), 60);
        assert_eq!(snapshot["payments"].as_array().unwrap().len(), 50);
        assert_eq!(set(0).await, StatusCode::NO_CONTENT);
        let paused = step(&pool).await.unwrap();
        let frozen: serde_json::Value = serde_json::from_str(&paused).unwrap();
        assert_eq!(frozen["rate"], 0);
        assert_eq!(snapshot["series"], frozen["series"]);
    }
}
