# Optimization History and Benchmark Scripts

[English](./optimization-history.en.md) | [简体中文](./optimization-history.md)

This document records the 11 optimization milestones of the `bitmagnet-rs` DHT crawler, ineffective/rollback directions, and benchmark/observation script usage. See [benchmark.en.md](./benchmark.en.md) for test conditions, standard commands, and full results.

## Optimization milestones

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

## Long-running steady-state fix (660s)

The full application experienced a throughput drop after roughly 8–10 minutes of running; this was reproduced on the same 1C/512M remote host with `bitmagnet-bench crawl --duration-secs 660 --report-interval-secs 60 --json`.

- **Before fix (baseline, 660s)**: 12,023 torrents, average **18.22 torrents/s (1,093 torrents/min)**, falling to **7 torrents/s** in the final buckets. Root cause: `sample_hashes_new` dropped 316/s→75/s, `sample_hashes_ignored` rose 17/s→200–296/s, and the KTable node pool declined 9,344→8,838 with new nodes rejected.
- **Fix (commit `0b93702`)**:
  - Sampling node scheduling: track `last_sampled_at` / `last_new_hash_at` / `no_new_samples`; exponentially back off nodes with no new hashes 300s→6h; obey the node-returned interval (60s–6h); prioritize the least-recently sampled nodes.
  - KTable `NODES_K` 640→1280, growing the node pool from about 9k to about 13.9k.
  - Discovery flow checks whether KTable can accept a node before writing to the seen cache.
  - Sampling backpressure: batch drops 60→10 when queues become shallow.
- **After fix (660s)**: 18,748 unique torrents, average **28.41 torrents/s (1,704 torrents/min)**, sustaining 22–28 torrents/s in the final buckets; CPU 57.7%, RSS 118 MB, peak 127.8 MB, no OOM/panic.

See [benchmark.en.md](./benchmark.en.md#long-running-steady-state-test--660-seconds) for the full before/after per-minute buckets and comparison with public data.

## Ineffective and rollback directions

The following directions were verified during iteration to have limited benefit or negative returns; avoid reverting to them:

- **Blindly raising concurrency before fixing underlying bottlenecks**: while UDP receive buffers, caches, node pools, and scheduling bottlenecks remain, increasing `scaling_factor` or metadata concurrency yields little and can amplify packet loss and queueing.
- **Stacking concurrency without enlarging the UDP receive buffer**: before `SO_RCVBUF=8MB`, receive-buffer overflow caused `RcvbufErrors` packet loss; more concurrency only added ineffective sends.
- **Reverting node dedup / peer filtering**: KTable node dedup, sampling node dedup, and private/invalid/IPv6 peer filtering reduce redundant sampling and useless peer requests; reverting them clearly lowers throughput.
- **Using 90s runs as acceptance results**: 90s runs are heavily affected by the first 15–30s warm-up ramp and short-term variance; do not mix or compare them with 120s results.
- **Disabling metadata retries and connect timeout management**: this reduces recovery after peer connection failures and lowers useful metadata output.
- **Extrapolating end-to-end performance from pure-crawl numbers**: the full application also includes PostgreSQL writes, HTTP/API, WebUI, and classifier processing, so end-to-end throughput is clearly lower than pure crawl; track them separately.

## Test and observation scripts

Both scripts live in `scripts/` and are executable.

### `scripts/dht-bench.sh`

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

### `scripts/dht-bench-observe.sh`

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
