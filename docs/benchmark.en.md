# Performance Testing

[English](./benchmark.en.md) | [简体中文](./benchmark.md)

This document records the conditions, methodology, results, and caveats for real-DHT crawl benchmarks of `bitmagnet-rs`. See [optimization-history.en.md](./optimization-history.en.md) for the optimization timeline.

## Test conditions

Unless stated otherwise, pure DHT crawler benchmarks were run in this environment:

- Remote test host: `<bench-host>` (Proxmox VM)
- Spec: 1 vCPU / 512 MiB RAM / Debian 12
- No database, no HTTP/WebUI, no classifier: pure DHT crawl
- Real public DHT network
- `scaling_factor=10`
- Standard duration: **120s**

About 90s vs 120s: during optimization iterations, many 90s runs were used for fast feedback. A 90s run is more affected by warm-up and short-term network/DHT variance, so the same configuration can produce noticeably different torrents/s at 90s and 120s; do not compare or mix them directly. Acceptance and side-by-side comparison should use a fresh 120s run. Even 120s results fluctuate with DHT nodes, peer reachability, and network conditions; compare only with the same command, host, and configuration.

## Standard command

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

See [optimization-history.en.md](./optimization-history.en.md) for detailed notes and ineffective/rollback directions.

## Long-running (steady state) test — 660 seconds

Test conditions: `<bench-host>` (1 vCPU / 512 MiB / Debian 12), no database, no HTTP/WebUI, real DHT, `scaling_factor=10`.

Standard command:

```bash
./dist/bitmagnet-bench-linux-amd64 crawl \
  --duration-secs 660 \
  --scaling-factor 10 \
  --report-interval-secs 60 \
  --json
```

### Before fix (baseline, 660s)

- Total: **12,023 torrents**
- Average: **18.22 torrents/s (1,093 torrents/min)**
- Final buckets fell to **7 torrents/s**

| Bucket | 60s | 120s | 180s | 240s | 300s | 360s | 420s | 480s | 540s | 600s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rate (torrents/s) | 31.5 | 33.1 | 32.0 | 22.1 | 19.9 | 13.2 | 11.9 | 11.0 | 10.0 | 7.4 |

Root cause: `sample_hashes_new` dropped from **316/s → 75/s**, while `sample_hashes_ignored` rose from **17/s → 200–296/s**; the KTable node pool declined from **9,344 → 8,838** and new nodes were rejected (`k_rej` 600+/s). Re-sampling the same old nodes and exhausting the node pool caused new-hash supply to decay.

### After fix (commit `0b93702`)

- Total: **18,748 unique torrents**
- Average: **28.41 torrents/s (1,704 torrents/min)**
- Final buckets stayed at **22–28 torrents/s**, with no collapse to a low-yield steady state
- Resources: CPU **57.7%**, RSS **118 MB**, peak **127.8 MB**, no OOM, no panic

| Bucket | 60s | 120s | 180s | 240s | 300s | 360s | 420s | 480s | 540s | 600s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Before rate (torrents/s) | 31.5 | 33.1 | 32.0 | 22.1 | 19.9 | 13.2 | 11.9 | 11.0 | 10.0 | 7.4 |
| After rate (torrents/s) | 29.8 | 31.7 | 38.7 | 30.6 | 29.4 | 27.4 | 27.3 | 22.7 | 23.2 | 27.7 |
| After new/s | 289 | 294 | 309 | 272 | 244 | 254 | 242 | 194 | 219 | 241 |
| After ignored/s | 20 | 37 | 66 | 58 | 67 | 71 | 67 | 87 | 82 | 90 |
| After KTable nodes | 8,083 | 11,511 | 12,868 | 13,310 | 13,507 | 13,628 | 13,688 | 13,760 | 13,836 | 13,891 |

Key fixes:

- Sampling node scheduling: track `last_sampled_at` / `last_new_hash_at` / `no_new_samples`; exponentially back off nodes that return no new hashes **300s → 6h**; obey the node's returned `interval` (**60s–6h**); prioritize the least-recently sampled nodes.
- KTable: `NODES_K` increased **640 → 1280**, growing the node pool from about **9k → about 13.9k**.
- Discovery flow: check whether KTable can accept a node before writing to the seen cache, so rejected nodes do not poison deduplication.
- Sampling backpressure: reduce the sample batch from **60 → 10** when queues become shallow.

<style>
.chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin:20px 0}
.chart-card{background:#0b1220;border:1px solid #26344a;border-radius:12px;padding:14px 14px 10px;box-shadow:0 8px 24px rgba(0,0,0,.28)}
.chart-card.wide{grid-column:1/-1}
.chart-card h3{margin:0 0 10px;color:#e2e8f0;font-size:15px;font-weight:600}
.chart-box{position:relative;height:320px;width:100%}
.chart-box.tall{height:360px}
.chart-note{color:#94a3b8;font-size:12px;margin:8px 0 0}
@media(max-width:640px){.chart-box{height:260px}.chart-box.tall{height:320px}}
</style>

## Performance Charts

<div class="chart-grid" markdown="0">
  <div class="chart-card wide">
    <h3>Optimization milestones: throughput trend (torrents/s)</h3>
    <div class="chart-box"><canvas id="milestoneChart"></canvas></div>
    <p class="chart-note">Real-DHT runs on the same 1C/512M remote host; labels and values match the table above.</p>
  </div>
  <div class="chart-card wide">
    <h3>660s long-run: before vs after fix (torrents/s)</h3>
    <div class="chart-box"><canvas id="longrunChart"></canvas></div>
    <p class="chart-note">Before fix fell to 7.4 torrents/s; after fix stayed at 22–28 torrents/s in the final buckets.</p>
  </div>
  <div class="chart-card wide">
    <h3>Public data comparison (torrents/s, log scale)</h3>
    <div class="chart-box tall"><canvas id="publicCompareChart"></canvas></div>
    <p class="chart-note">Hardware, network, and counting methodology differ; compare magnitudes only.</p>
  </div>
</div>
<script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
<script>
(function () {
  Chart.defaults.color = '#cbd5e1';
  Chart.defaults.borderColor = 'rgba(148,163,184,0.16)';
  const grid = 'rgba(148,163,184,0.16)';
  const text = '#cbd5e1';
  new Chart(document.getElementById('milestoneChart'), {
    type: 'line',
    data: {
      labels: [
    '2.16 Original version',
    '5.74 Non-blocking send_hash + concurrency scaling',
    '6.18 Dedicated sample semaphore + node IP dedup',
    '13.44 End-to-end concurrency scaling',
    '17.00 Concurrency 850',
    '17.45 Peer filtering + counters',
    '19.61 Cache pruning / sample interval / NODES_K 320',
    '23.87 Metadata retry / dedup + fallback depth',
    '28.13 UDP receive buffer 8 MB',
    '31.25 NODES_K 640',
    '32.95 Tighter sample interval, 120s run'
      ],
      datasets: [{
        label: 'torrents/s',
        data: [2.16, 5.74, 6.18, 13.44, 17.00, 17.45, 19.61, 23.87, 28.13, 31.25, 32.95],
        borderColor: '#38bdf8',
        backgroundColor: 'rgba(56,189,248,0.18)',
        pointBackgroundColor: '#38bdf8',
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.25,
        fill: false
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: text } },
        tooltip: {
          callbacks: { label: function (ctx) { return ctx.parsed.y.toFixed(2) + ' torrents/s'; } }
        }
      },
      scales: {
        x: { ticks: { color: text, maxRotation: 45, minRotation: 0 }, grid: { color: grid } },
        y: {
          beginAtZero: true,
          title: { display: true, text: 'torrents/s', color: text },
          ticks: { color: text },
          grid: { color: grid }
        }
      }
    }
  });
})();
</script>
<script>
(function () {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.color = '#cbd5e1';
  Chart.defaults.borderColor = 'rgba(148,163,184,0.16)';
  const grid = 'rgba(148,163,184,0.16)';
  const text = '#cbd5e1';
  new Chart(document.getElementById('longrunChart'), {
    type: 'line',
    data: {
      labels: ['60s', '120s', '180s', '240s', '300s', '360s', '420s', '480s', '540s', '600s'],
      datasets: [
        {
          label: 'Before fix (baseline)',
          data: [31.5, 33.1, 32.0, 22.1, 19.9, 13.2, 11.9, 11.0, 10.0, 7.4],
          borderColor: '#f87171',
          backgroundColor: 'rgba(248,113,113,0.15)',
          pointBackgroundColor: '#f87171',
          pointRadius: 3,
          tension: 0.25,
          fill: false
        },
        {
          label: 'After fix (0b93702)',
          data: [29.8, 31.7, 38.7, 30.6, 29.4, 27.4, 27.3, 22.7, 23.2, 27.7],
          borderColor: '#34d399',
          backgroundColor: 'rgba(52,211,153,0.15)',
          pointBackgroundColor: '#34d399',
          pointRadius: 3,
          tension: 0.25,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: text } },
        tooltip: {
          callbacks: { label: function (ctx) { return ctx.dataset.label + ': ' + ctx.parsed.y.toFixed(1) + ' torrents/s'; } }
        }
      },
      scales: {
        x: { title: { display: true, text: 'Bucket', color: text }, ticks: { color: text }, grid: { color: grid } },
        y: {
          beginAtZero: true,
          title: { display: true, text: 'torrents/s', color: text },
          ticks: { color: text },
          grid: { color: grid }
        }
      }
    }
  });
})();
</script>
<script>
(function () {
  if (typeof Chart === 'undefined') return;
  Chart.defaults.color = '#cbd5e1';
  Chart.defaults.borderColor = 'rgba(148,163,184,0.16)';
  const grid = 'rgba(148,163,184,0.16)';
  const text = '#cbd5e1';
  const colors = ['#38bdf8', '#60a5fa', '#93c5fd', '#818cf8', '#a78bfa', '#f472b6', '#34d399'];
  new Chart(document.getElementById('publicCompareChart'), {
    type: 'bar',
    data: {
      labels: [
      'bitmagnet FAQ upper bound (1,000/min)',
      'bitmagnet author (5k/hour)',
      'HN community (1–2/s, midpoint)',
      'Reddit r/homelab (2M/week)',
      'MagnetDB (5.75 years)',
      'IEEE Sybil (32,768 nodes)',
      'bitmagnet-rs 120s run (32.95)'
      ],
      datasets: [{
        label: 'torrents/s (log scale)',
        data: [16.7, 1.4, 1.5, 3.3, 0.16, 13.5, 32.95],
        backgroundColor: colors,
        borderRadius: 5
      }]
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { labels: { color: text } },
        tooltip: {
          callbacks: { label: function (ctx) { return ctx.parsed.x + ' torrents/s'; } }
        }
      },
      scales: {
        x: {
          type: 'logarithmic',
          title: { display: true, text: 'torrents/s (log scale)', color: text },
          ticks: { color: text },
          grid: { color: grid }
        },
        y: { ticks: { color: text }, grid: { color: grid } }
      }
    }
  });
})();
</script>

## Comparison with public data (including methodology differences)

| Source / approach | Reported data | Rate | Methodology / notes | Link |
|---|---|---:|---|---|
| bitmagnet official FAQ | Typical **100–1,000 torrents/min** | 1.7–16.7 torrents/s | Official notes that performance slows as the index grows; varies by deployment | https://bitmagnet.io/faq.html |
| bitmagnet author | **5k torrents/hour**, M2 Mac Mini at 2–10% CPU | ≈1.4 torrents/s | Author-reported figure | — |
| Hacker News user | **4,000 torrents in 30–60 minutes**, <100 KB/s, 6% CPU | ≈1–2 torrents/s | Community single-host measurement | https://news.ycombinator.com/item?id=37777347 |
| Reddit r/homelab | About **2 million torrents/week** | ≈3.3 torrents/s | Community long-running report | — |
| MagnetDB (arXiv 2501.09275) | magnetico **28,606,694 torrents over 5.75 years** | ≈0.16 torrents/s (about 13.6k/day) | Long-term average including index growth and operational variance | https://arxiv.org/abs/2501.09275 |
| IEEE DSC 2016, *A Measurement Study on Mainline DHT and Magnet Link* | **10,149,649 magnet links over 10 days** | ≈13.5 torrents/s | Used **32,768 Sybil nodes** passively receiving `get_peers` (Sybil attack, not a sampling crawler) | https://ieeexplore.ieee.org/document/7866102 |

Conclusion: at **28.41 torrents/s (1,704 torrents/min)** on a single 1 vCPU / 512 MiB host with a sampling crawler, this project exceeds the bitmagnet FAQ's 1,000 torrents/min upper bound. However, this is an **11-minute** short long-run and still far from the steady-state magnitude of MagnetDB's 5-year average (~0.16/s); a longer observation is required. Sources differ in hardware, network, whether database/HTTP is included, node strategy, and counting methodology, so they are not strict benchmark reproductions.

## Caveats

- Do not compare 90s and 120s results directly: 90s results are more sensitive to the first 15–30s warm-up ramp and short-term DHT fluctuations.
- Single runs can vary noticeably; the same configuration may differ by several torrents/s at different times. At least two consecutive 120s runs give a better stability indication.
- These figures are **pure crawl** numbers and exclude end-to-end costs of PostgreSQL writes, HTTP/GraphQL/Torznab serving, embedded WebUI, classifier, and queue processing.
- Real DHT throughput depends on public connectivity, upstream node responsiveness, peer liveness, and carrier NAT/rate limits; different hosts, IPs, and times of day can differ substantially.

## Full application end-to-end test (1C/512M)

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

### Full-application long-run stability observations

- **2026-12-16 21:57 restart (pre-fix build)**: first 7 minutes reached **500–1,470 torrents/min**; after 14:05 UTC it dropped to **50–134 torrents/min** (average about **75 torrents/min**) — the same root cause as the long-running benchmark drop.
- **After fix (commit `0b93702`, 23:10 restart)**: during the first 5 minutes after restart, torrents grew from **17,138 → 23,173** (about **1,150 torrents/min**).

## Benchmark scripts

Both scripts live in `scripts/` and are executable. See [optimization-history.en.md](./optimization-history.en.md#test-and-observation-scripts) for more usage.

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

## Offline core microbenchmarks and HTTP observability benchmark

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

## References

- [bitmagnet FAQ](https://bitmagnet.io/faq.html)
- [upstream bitmagnet repository](https://github.com/bitmagnet-io/bitmagnet)
- [GitHub issue #433: node deduplication (+80%)](https://github.com/bitmagnet-io/bitmagnet/issues/433)
- [Hacker News discussion](https://news.ycombinator.com/item?id=37777347)
- [MagnetDB: arXiv 2501.09275](https://arxiv.org/abs/2501.09275)
- [IEEE DSC 2016: A Measurement Study on Mainline DHT and Magnet Link](https://ieeexplore.ieee.org/document/7866102)
