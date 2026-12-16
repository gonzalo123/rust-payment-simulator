FROM rust:1-bookworm AS build
WORKDIR /app
COPY Cargo.* ./
COPY migrations migrations
COPY src src
RUN cargo build --locked --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/target/release/pulse /usr/local/bin/pulse
USER 10001
HEALTHCHECK --interval=10s --timeout=4s --start-period=30s CMD curl -fsS http://localhost:3000/api/health || exit 1
CMD ["pulse"]
