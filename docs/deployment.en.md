# Deployment & Configuration

[English](./deployment.en.md) | [简体中文](./deployment.md)

This page covers quick start, Docker Compose, configuration, building from source, LazyCat LPK packaging/installation, and WebUI/API endpoints for `bitmagnet-rs`. For benchmarks and optimization history, see [benchmark.en.md](./benchmark.en.md) and [optimization-history.en.md](./optimization-history.en.md).

## Quick Start (Docker Compose)

```bash
docker compose up -d
```

Default configuration lives in [`docker-compose.yml`](../docker-compose.yml) at the repository root:

| Item | Default |
|---|---|
| Web UI / API | `http://localhost:3333/webui/` |
| HTTP listen | `3333/tcp` |
| DHT listen | `3334/udp` |
| PostgreSQL | Compose service `postgres`, port `5432` internally |
| Persistence | `postgres-data` Docker volume |
| Default image | `ghcr.io/zerokaze420/bitmagnet-rs:latest` (versioned tags such as `:0.2.10` are also available) |

Health checks are configured for both the application and PostgreSQL. Stop the stack:

```bash
docker compose down
```

Use `docker compose down -v` only when you want to delete the PostgreSQL data volume.

## Configuration

### Environment variables

| Variable | Default / example | Description |
|---|---|---|
| `DATABASE_URL` | `postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable` | PostgreSQL connection string |
| `RUST_LOG` | `info` | `tracing-subscriber` log filter |
| `MALLOC_ARENA_MAX` | `2` (recommended for small hosts) | Limit glibc allocator arenas |
| `MALLOC_TRIM_THRESHOLD_` | `131072` (recommended) | Encourage allocator memory trimming |
| `OIDC_REDIRECT_PATH` | `/auth/oidc/callback` | OIDC callback path |
| `OIDC_CLIENT_ID` | `<client-id>` | OIDC client ID |
| `OIDC_CLIENT_SECRET` | `<client-secret>` | OIDC client secret |
| `OIDC_ISSUER_URI` | `<issuer-url>` | OIDC issuer URL |
| `OIDC_AUTH_URI` / `OIDC_TOKEN_URI` / `OIDC_USERINFO_URI` | optional | Override endpoints when the provider lacks standard discovery |

Uncomment and fill OIDC values under `bitmagnet.environment` in `docker-compose.yml`, or pass environment variables directly. Never commit real credentials or internal addresses to the public repository.

### Worker arguments

| Argument | Default | Description |
|---|---|---|
| `--keys` | `http_server,dht_crawler` | Comma-separated worker keys |
| `--all` | off | Run all built-in workers (`http_server`, `dht_crawler`) |
| `--database-url` | `DATABASE_URL` or local default | PostgreSQL connection string |
| `--http-listen` | `:3333` | HTTP listen address |
| `--dht-listen` | `0.0.0.0:3334` | DHT UDP listen address |
| `--scaling-factor` | `10` | Crawler concurrency scaling factor |
| `--allow-ipv6` | off | Enable IPv6 nodes/peers |
| `--bootstrap` | built-in list | Comma-separated bootstrap nodes overriding defaults |

## Build from Source

Prerequisites: Rust stable, Bun, and optionally Docker or PostgreSQL for local runs.

```bash
# 1) Build the Web UI; output goes to webui/dist and is embedded into the binary
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# 2) Build release binaries
cargo build --release --bins
```

Artifacts in `target/release/`:

- `target/release/bitmagnet`: main application
- `target/release/bitmagnet-bench`: benchmark and observation CLI

Optional: prepare the standalone application binary.

```bash
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

Run the backend directly:

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable"
```

Open `http://localhost:3333/webui/`. Run tests:

```bash
cargo test --lib
cargo test
```

## LPK (LazyCat)

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

The LPK uses [`lzc-manifest.yml`](../lzc-manifest.yml) and [`package.yml`](../package.yml):

- Packages the application and PostgreSQL service
- Persists data under `/lzcapp/var`
- Uses OIDC callback `/auth/oidc/callback`
- After installation, open the app domain assigned by LazyCat and sign in with the platform account

## Web UI and API Endpoints

| Path | Description |
|---|---|
| `/webui/` | Embedded React Web UI |
| `/status` | Health status and version information |
| `/metrics` | Prometheus text metrics |
| `/graphql` | GraphQL API (`POST` queries) |
| `/torznab/api` | Torznab API (e.g. `?t=caps`, search) |
| `/torznab/{profile}/api` | Profile-specific Torznab API |
| `/import` | Import endpoint |
| `/auth/oidc/login`, `/auth/oidc/callback` | OIDC login and callback |
| `/auth/me`, `/auth/providers`, `/auth/logout` | Auth status and logout |

Health check command:

```bash
bitmagnet healthcheck
```

More documentation:

- [Performance testing and results](./benchmark.en.md)
- [Optimization history](./optimization-history.en.md)
- [Contributing guide](../CONTRIBUTING.md)
