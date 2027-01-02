# syntax=docker/dockerfile:1
# Build context: the repository root.

FROM rust:1.96-slim-bookworm AS build

WORKDIR /src
COPY apps/replay-worker/Cargo.toml apps/replay-worker/Cargo.lock ./
COPY apps/replay-worker/src ./src

RUN --mount=type=cache,target=/usr/local/cargo/registry,id=cargo-registry-replay-worker \
    cargo build --release --locked --bin replay-worker \
  && cp target/release/replay-worker /replay-worker

FROM debian:bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && useradd --system --no-create-home --uid 10001 worker

COPY --from=build /replay-worker /usr/local/bin/replay-worker

LABEL org.opencontainers.image.source="https://github.com/sarpbc/sarpbc"

USER worker

CMD ["/usr/local/bin/replay-worker"]
