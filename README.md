# bitmagnet-rs

English | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)
[![Latest release](https://img.shields.io/github/v/release/zerokaze420/bitmagnet-rs?label=release&sort=semver)](https://github.com/zerokaze420/bitmagnet-rs/releases/latest)
[![Rust 2021](https://img.shields.io/badge/Rust-2021-orange?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![GHCR image](https://img.shields.io/badge/ghcr.io-bitmagnet--rs-blue?logo=docker&logoColor=white)](https://github.com/zerokaze420/bitmagnet-rs/pkgs/container/bitmagnet-rs)

> **Alpha notice:** This project is currently in **Alpha** and has only been **partially validated in production** (alpha, partially validated in production). Protocols, APIs, and configuration may still change; use in production with caution. Online-validation benchmark records are currently kept in [docs/benchmark.md](./docs/benchmark.md) ([English](./docs/benchmark.en.md)) and [docs/optimization-history.md](./docs/optimization-history.md) ([English](./docs/optimization-history.en.md)).

Rust port of the bitmagnet-ng backend: a DHT crawler, BEP 9 metadata fetcher, BEP 33 scraper, content classifier, PostgreSQL storage, Torznab/GraphQL/HTTP API, and an embedded React Web UI.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Quick Start (Docker Compose)](#quick-start-docker-compose)
- [Build from Source](#build-from-source)
- [Configuration](#configuration)
- [LPK (LazyCat)](#lpk-lazycat)
- [Performance](#performance)
- [Vibe Coding](#vibe-coding)
- [Testing](#testing)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [License](#license)

## Overview

`bitmagnet-rs` is a self-hosted BitTorrent DHT crawler and search backend written in Rust. It discovers info hashes over the mainline DHT, fetches metadata from peers, classifies torrents, persists them to PostgreSQL, and exposes search and integration endpoints through GraphQL, Torznab, and a compact embedded Web UI.

It is designed as a drop-in Rust backend with PostgreSQL migrations compatible with the bitmagnet-ng schema.

## Features

- DHT BEP 5/32/33/51: routing table, responder/client, concurrent metadata fetching, and peer filtering
- PostgreSQL migrations compatible with bitmagnet-ng (goose-style version table), classifier, `torrent_contents` persistence, and blocking manager
- HTTP endpoints: `/status`, `/metrics`, `/graphql`, `/torznab/api`, `/import`, `/webui`
- Embedded React Web UI served directly from the binary; no separate frontend process required
- Native OIDC login (`/auth/oidc/login` and `/auth/oidc/callback`) and local account support
- LazyCat LPK V2 packaging for one-click private deployment
- Standalone `bitmagnet-bench` CLI for offline core microbenchmarks, HTTP API observability benchmarks, and real-DHT crawl throughput tests

## Quick Start (Docker Compose)

Start the complete stack with PostgreSQL and the embedded Web UI:

```bash
docker compose up -d
```

Then open `http://localhost:3333/webui/`.

Default configuration lives in [`docker-compose.yml`](./docker-compose.yml):

- The application exposes port `3333/tcp` for HTTP/WebUI/API and `3334/udp` for DHT.
- PostgreSQL data is persisted in the `postgres-data` volume.
- The default image is `ghcr.io/zerokaze420/bitmagnet-rs:latest`; a versioned tag such as `ghcr.io/zerokaze420/bitmagnet-rs:0.2.10` is also published.
- Health checks are configured for both the application and PostgreSQL.

Stop the stack with `docker compose down` (add `-v` only if you want to remove the PostgreSQL data volume).

## Build from Source

Prerequisites: Rust (stable toolchain), Bun, and optionally Docker or PostgreSQL for local runs.

```bash
# 1) Build the Web UI; output goes to webui/dist and is embedded into the binary
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# 2) Build release binaries: bitmagnet and bitmagnet-bench
cargo build --release --bins

# Optional: prepare the standalone application binary
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

Run the backend directly (requires a reachable PostgreSQL database):

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable"
```

Then open `http://localhost:3333/webui/`.

## Configuration

The application reads standard environment variables and CLI flags. The Docker Compose file includes a minimal working configuration.

### Environment variables

| Variable | Default / example | Description |
|---|---|---|
| `DATABASE_URL` | `postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable` | PostgreSQL connection string |
| `RUST_LOG` | `info` | Log filter for `tracing-subscriber` |
| `MALLOC_ARENA_MAX` | `2` (recommended for small hosts) | Limit glibc allocator arenas |
| `MALLOC_TRIM_THRESHOLD_` | `131072` (recommended) | Encourage allocator memory trimming |
| `OIDC_REDIRECT_PATH` | `/auth/oidc/callback` | OIDC callback path |
| `OIDC_CLIENT_ID` | `<client-id>` | OIDC client identifier |
| `OIDC_CLIENT_SECRET` | `<client-secret>` | OIDC client secret |
| `OIDC_ISSUER_URI` | `<issuer-url>` | OIDC issuer URL |
| `OIDC_AUTH_URI` / `OIDC_TOKEN_URI` / `OIDC_USERINFO_URI` | optional | Override OIDC endpoints when the provider does not expose standard discovery values |

Enable OIDC by uncommenting and filling the relevant values under `bitmagnet.environment` in `docker-compose.yml`, or by setting the environment variables directly.

### Worker arguments

| Argument | Default | Description |
|---|---|---|
| `--keys` | `http_server,dht_crawler` | Comma-separated worker keys to run |
| `--all` | off | Run all built-in workers (`http_server`, `dht_crawler`) |
| `--database-url` | `DATABASE_URL` or local default | PostgreSQL connection string |
| `--http-listen` | `:3333` | HTTP listen address |
| `--dht-listen` | `0.0.0.0:3334` | DHT UDP listen address |
| `--scaling-factor` | `10` | Crawler concurrency scaling factor |
| `--allow-ipv6` | off | Enable IPv6 nodes/peers |
| `--bootstrap` | built-in list | Comma-separated bootstrap nodes overriding defaults |

## LPK (LazyCat)

Build and install the LazyCat LPK package:

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

The LPK packages the application and PostgreSQL with persistent storage under `/lzcapp/var` and OIDC callback `/auth/oidc/callback`. After installation, open the application domain assigned by LazyCat and sign in with the platform account.

## Performance

Benchmarks are run as pure DHT crawl workloads on a single 1 vCPU / 512 MiB host with no database, HTTP server, or Web UI enabled, using the real public DHT and `scaling_factor=10`.

| Benchmark | Result |
|---|---:|
| 120s pure DHT crawl (real DHT) | **32.95 torrents/s ≈ 1,977 torrents/min** |
| Improvement vs 2.16 torrents/s initial baseline | **~15×** |
| 5-hour long-run average | **11.69 torrents/s = 701 torrents/min** |

The short 120s run measures peak core crawler throughput; the 5-hour run shows gradual decay as duplicate hash share rises, even while sampling remains active. See full conditions, counters, charts, and public-data comparison in [docs/benchmark.md](./docs/benchmark.md) (English: [docs/benchmark.en.md](./docs/benchmark.en.md)); see [docs/optimization-history.md](./docs/optimization-history.md) (English: [docs/optimization-history.en.md](./docs/optimization-history.en.md)) for the optimization timeline and reverted experiments. The documentation index is at [docs/index.md](./docs/index.md).

Benchmark tooling is included:

- `scripts/dht-bench.sh` runs the standard real-DHT crawl benchmark and saves JSON output.
- `scripts/dht-bench-observe.sh` samples CPU, RSS, fd count, and network counters from `/proc` into a CSV time series.
- `bitmagnet-bench protocol` runs offline core microbenchmarks; `bitmagnet-bench api` benchmarks HTTP observability/API endpoints without frontend assets.

## Vibe Coding

This project is developed with **Vibe Coding**: most implementation is written by AI coding agents, while humans review changes, run tests, maintain benchmarks, and handle releases. The code is validated against the repository's test suite and performance benchmarks rather than by claims alone; all changes are expected to pass CI/tests and be evaluated on the documented benchmark conditions. Contributions are welcome — please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a PR.

## Testing

Run the test suite:

```bash
cargo test
# Faster library-only test run used by contributors
cargo test --lib
```

For performance changes, run the required benchmark workflow described in [CONTRIBUTING.md](./CONTRIBUTING.md) and [docs/benchmark.md](./docs/benchmark.md).

## Documentation

- [Documentation index](./docs/index.md)
- [Performance testing and results](./docs/benchmark.md) ([English](./docs/benchmark.en.md))
- [Optimization history and benchmark scripts](./docs/optimization-history.md) ([English](./docs/optimization-history.en.md))
- [Contributing guide](./CONTRIBUTING.md) ([Chinese](./CONTRIBUTING.zh-CN.md))
- [AGENTS.md](./AGENTS.md) — internal agent working rules

## Contributing

Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before submitting a pull request. It describes required tests, release-building checks, bilingual documentation updates, commit conventions, and the mandatory performance-testing process for crawler changes.

## License

MIT. Based on [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / upstream [bitmagnet](https://github.com/bitmagnet-io/bitmagnet).
