# bitmagnet-rs

[English](./README.en.md) | [简体中文](./README.md)

Rust port of the bitmagnet-ng backend: DHT crawler, BEP 9 metadata fetching, BEP 33 scrape, content classification, PostgreSQL storage, Torznab/GraphQL/HTTP API, and an embedded React Web UI.

## Features

- DHT BEP 5/32/33/51, routing table, responder/client, concurrent metadata fetching and filtering
- PostgreSQL migrations compatible with bitmagnet-ng (goose-style version table)
- Classifier, `torrent_contents` persistence, blocking manager
- `/status`, `/metrics`, `/graphql`, `/torznab/api`, `/import`, `/webui`
- Native OIDC login (LazyCat unified OIDC: `/auth/oidc/login` and `/auth/oidc/callback`)
- LPK V2 LazyCat application configuration

## Build

```bash
# Web UI (output goes to webui/dist and is embedded into the binary)
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# Release binary
cargo build --release
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

## Run

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable"
```

Open `http://localhost:3333/webui/`.

## Docker Compose deployment

```bash
docker compose up -d
```

Default configuration is in [`docker-compose.yml`](./docker-compose.yml): the application exposes `3333/tcp` and `3334/udp`, and PostgreSQL data is persisted in the `postgres-data` volume. Open `http://localhost:3333/webui/`.

For LazyCat OIDC, uncomment and fill in the following in `bitmagnet.environment` in `docker-compose.yml`:

```yaml
OIDC_REDIRECT_PATH: /auth/oidc/callback
OIDC_CLIENT_ID: your-client-id
OIDC_CLIENT_SECRET: your-client-secret
OIDC_ISSUER_URI: https://your-box.heiyu.space/sys/oauth
```

The image can be `ghcr.io/zerokaze420/bitmagnet-rs:latest` or `docker.io/erfu81856/bitmagnet-rs:0.2.9`.

## LazyCat LPK

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

Published image: `docker.io/erfu81856/bitmagnet-rs:0.2.9`; database uses the official image `postgres:16-alpine`. LazyCat OIDC callback `/auth/oidc/callback` is configured; after installation, visit `https://bitmagnet-rs.<your-box-domain>` to use unified login.

## Automatic image publishing

Pushing `main` or `v*.*.*` tags triggers GitHub Actions to build and push GHCR images:

- `ghcr.io/zerokaze420/bitmagnet-rs:latest`
- `ghcr.io/zerokaze420/bitmagnet-rs:<version>`

## Performance testing

### Test conditions

Unless stated otherwise, pure DHT crawler benchmarks were run in this environment:

- Remote test host: `<bench-host>` (Proxmox VM)
- Spec: 1 vCPU / 512 MiB RAM / Debian 12
- No database, no HTTP/WebUI, no classifier: pure DHT crawl
- Real public DHT network
- `scaling_factor=10`
- Standard duration: **120s**

About 90s vs 120s: during optimization iterations, many 90s runs were used for fast feedback. A 90s run is more affected by warm-up and short-term network/DHT variance, so the same configuration can produce noticeably different torrents/s at 90s and 120s; do not compare or mix them directly. Acceptance and side-by-side comparison should use a fresh 120s run. Even 120s results fluctuate with DHT nodes, peer reachability, and network conditions; compare only with the same command, host, and configuration.

### Standard command

```bash
./dist/bitmagnet-bench-linux-amd64 crawl \
  --duration-secs 120 \
  --scaling-factor 10 \
  --report-interval-secs 20 \
  --json
```

Common options:

| Option | Default | Description |
|---|---:|---|
| `--duration-secs` | `120` | Crawl benchmark duration in seconds |
| `--scaling-factor` | `10` | Crawler concurrency scaling factor |
| `--report-interval-secs` | `10` | Time-series sampling interval in seconds |
| `--listen` | `0.0.0.0:3334` | DHT UDP listen address |
| `--allow-ipv6` | off | Enable IPv6 nodes/peers |
| `--bootstrap` | built-in list | Comma-separated bootstrap nodes overriding defaults |
| `--metadata-timeout-ms` | `6000` | Per-peer metadata request timeout |
| `--meta-info-timeout-ms` | `15000` | Total metadata budget per info_hash |
| `--dht-query-timeout-ms` | `4000` | DHT query timeout |
| `--json` | off | Emit full JSON with counters, samples, and time series |

`bitmagnet-bench` does not embed Web frontend assets and never requests `/webui/assets`, so it measures core crawler throughput without browser/frontend overhead.

### Optimization milestones

Real public-DHT results on the same remote host (`scaling_factor=10`):

| Stage | Main change | Duration | Rate (torrents/s) | Notes |
|---|---|---:|---:|---|
| Baseline | Initial real baseline before full-app work | 120s | 2.16 | Starting baseline |
| 1 | Metadata concurrency, get_peers fallback, non-blocking hash dispatch | 90s | 5.74 | First optimization round |
| 2 | Dedicated sampling semaphore, KTable node dedup, pre-ping capacity check | 90s | 6.18 | Found node-pool/scheduling bottleneck |
| 3 | End-to-end concurrency scaling and higher metadata concurrency | 90s | 13.44 | Large throughput jump |
| 4 | Concurrency raised to the 850 level, cache/queue expansion | 90s | 17.00 | Approaching 1,000 torrents/min |
| 5 | Private/invalid/IPv6 peer filtering and stage counters | 90s | 17.45 | Continued stable gains |
| 6 | Cache pruning fix, sampling interval and node-pool tuning | 120s | 19.61 | First 120s run over 1,000 torrents/min |
| 7 | 800ms peer connect timeout, metadata retry, dedup tracking | 90s | 23.87 | Peer connection failure management |
| 8 | UDP `SO_RCVBUF=8MB` to eliminate receive-buffer drops, faster warm-up | 90s | 28.13 | Found and fixed `RcvbufErrors` packet loss |
| 9 | KTable `NODES_K=640`, larger sampling pool, adjusted intervals | 90s | 31.25 | Reduced redundant resampling |
| 10 | Final 120s acceptance run | **120s** | **32.95** | **3,954 torrents / 120s ≈ 1,977 torrents/min, CPU 63%, RSS 113 MB** |

Key resources for the final 120s run: about 63% CPU on 1 vCPU, peak process RSS about 113 MB, host network receive about 2.7 MiB/s; `unique_torrents=3954` (no duplicate counting).

### Comparison with official/community numbers

- bitmagnet official FAQ: typically **100–1,000 torrents/min** (about 1.7–16.7 torrents/s)
- bitmagnet author's report: about **5k torrents/hour ≈ 1.4 torrents/s**
- Hacker News community measurements: about **1–2 torrents/s**

On the 1C/512M remote host, this project's pure-crawl 120s run reached **32.95 torrents/s ≈ 1,977 torrents/min**. Hardware, network egress, peer reachability, and methodology differ, so treat these numbers as rough order-of-magnitude references rather than strict reproductions.

### Caveats

- Do not compare 90s and 120s results directly: 90s results are more sensitive to the first 15–30s warm-up ramp and short-term DHT fluctuations.
- Single runs can vary noticeably; the same configuration may differ by several torrents/s at different times. At least two consecutive 120s runs give a better stability indication.
- These figures are **pure crawl** numbers and exclude end-to-end costs of PostgreSQL writes, HTTP/GraphQL/Torznab serving, embedded WebUI, classifier, and queue processing.
- Real DHT throughput depends on public connectivity, upstream node responsiveness, peer liveness, and carrier NAT/rate limits; different hosts, IPs, and times of day can differ substantially.

### Full application end-to-end test (1C/512M)

The full stack was tested natively (no Docker) on the same `<bench-host>` host (1 vCPU / 512 MiB / Debian 12):

- PostgreSQL 15 installed via apt, tuned down (`shared_buffers`, etc.) for 512 MiB
- `bitmagnet worker run --keys=http_server,dht_crawler`
- Embedded WebUI + HTTP API + DHT crawler

Results:

- Startup about **5.1s** (including 30 migrations and HTTP listener ready)
- `/webui/`, `/status`, `/metrics`, `/graphql` (POST health), and `/torznab/api?t=caps` all returned **HTTP 200**
- About **3,963 torrents** ingested in **~4 minutes** (plus tens of thousands of torrent files)
- The single vCPU was effectively saturated once PostgreSQL/autovacuum were included
- Application RSS went from about **74 MB to 196 MB**; minimum host available memory was about 190–230 MB; no OOM occurred
- PostgreSQL slow-statement warnings appeared (1–2.7s); end-to-end throughput is clearly lower than the pure-crawl benchmark

### Benchmark scripts

Both scripts live in `scripts/` and are executable.

#### `scripts/dht-bench.sh`

Runs a real-DHT crawl benchmark with standard defaults:

```text
--duration-secs 120 --scaling-factor 10 --report-interval-secs 20 --json
```

It prints JSON to stdout and saves it (default: `bench-results/dht-bench-<timestamp>.json`):

```bash
# Standard 120s run
scripts/dht-bench.sh

# Override defaults with extra arguments
scripts/dht-bench.sh --duration-secs 90 --scaling-factor 10
scripts/dht-bench.sh --duration-secs 120 --metadata-timeout-ms 6000 --dht-query-timeout-ms 4000

# Custom output file or binary
OUT_FILE=bench-results/run.json scripts/dht-bench.sh
BITMAGNET_BENCH=/path/to/bitmagnet-bench scripts/dht-bench.sh
```

#### `scripts/dht-bench-observe.sh`

Samples CPU, RSS, fd count, and network bytes for the target process from `/proc` every N seconds and writes a CSV time series:

```bash
# Observe a specific PID every 5s for 130s
scripts/dht-bench-observe.sh --pid <pid> --interval 5 --duration 130

# Auto-detect a running bitmagnet-bench crawl / bitmagnet process
scripts/dht-bench-observe.sh --interval 5 --duration 130

# Run bench in the background while observing it
./dist/bitmagnet-bench-linux-amd64 crawl \
  --duration-secs 120 --scaling-factor 10 --report-interval-secs 20 --json \
  > /tmp/dht-bench.json &
BENCH_PID=$!
scripts/dht-bench-observe.sh --pid "$BENCH_PID" --interval 5 --duration 130
wait "$BENCH_PID"
```

CSV columns:

```text
timestamp,elapsed_s,rss_kb,cpu_percent,fd_count,net_rx_bytes,net_tx_bytes,net_rx_bps,net_tx_bps
```

Notes: CPU uses utime+stime deltas from `/proc/<pid>/stat`; RSS comes from `VmRSS` in `/proc/<pid>/status`; fd count counts entries in `/proc/<pid>/fd`; network bytes are summed over non-loopback interfaces in `/proc/<pid>/net/dev` (network-namespace totals, not strictly per-process traffic).

### Offline core microbenchmarks and HTTP observability benchmark

`bitmagnet-bench` also offers offline protocol microbenchmarks that do not touch the public DHT, and an HTTP API/observability benchmark that does not fetch frontend assets.

Offline core microbenchmarks:

```bash
./dist/bitmagnet-bench-linux-amd64 protocol --iterations 2000
./dist/bitmagnet-bench-linux-amd64 protocol --iterations 2000 --json
```

HTTP observability/API benchmark (only `/status`, `/metrics`, `/torznab/api?t=caps`, `/graphql`; never `/webui/`):

```bash
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --requests 200 --concurrency 16
# Optionally sample peak RSS for a target PID and emit JSON
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --pid <bitmagnet_pid> --json
# Provide a session token when authentication is required
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --token <session-token>
```

Building `bitmagnet-bench`:

```bash
cargo build --release --bin bitmagnet-bench
cp target/release/bitmagnet-bench dist/bitmagnet-bench-linux-amd64
```

### References

- [bitmagnet FAQ](https://bitmagnet.io/faq.html)
- [upstream bitmagnet repository](https://github.com/bitmagnet-io/bitmagnet)
- [GitHub issue #433: node deduplication (+80%)](https://github.com/bitmagnet-io/bitmagnet/issues/433)
- [Hacker News discussion](https://news.ycombinator.com/item?id=37777347)

## Tests

```bash
cargo test
```

## License

MIT. Based on [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / upstream bitmagnet.
