# bitmagnet-rs

[简体中文](./README.md) | [English](./README.en.md)

Rust 版 bitmagnet-ng 后端：DHT 爬虫、BEP 9 元数据抓取、BEP 33 scrape、内容分类、PostgreSQL 存储、Torznab/GraphQL/HTTP API，以及内嵌 React Web UI。

## 功能

- DHT BEP 5/32/33/51、路由表、responder/client、元数据并发竞速与过滤
- PostgreSQL 迁移兼容 bitmagnet-ng（goose 风格版本表）
- 分类器、`torrent_contents` 入库、blocking manager
- `/status`、`/metrics`、`/graphql`、`/torznab/api`、`/import`、`/webui`
- 原生 OIDC 登录（懒猫微服统一 OIDC，`/auth/oidc/login` 与 `/auth/oidc/callback`）
- LPK V2 懒猫微服应用配置

## 构建

```bash
# Web UI（产物进入 webui/dist 并嵌入二进制）
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# Release 二进制
cargo build --release
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

## 运行

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable"
```

打开 `http://localhost:3333/webui/`。

## Docker Compose 部署

```bash
docker compose up -d
```

默认配置见 [`docker-compose.yml`](./docker-compose.yml)：应用暴露 `3333/tcp` 与 `3334/udp`，PostgreSQL 数据持久化到 `postgres-data` 卷。打开 `http://localhost:3333/webui/`。

如需懒猫 OIDC，在 `docker-compose.yml` 的 `bitmagnet.environment` 中取消注释并填写：

```yaml
OIDC_REDIRECT_PATH: /auth/oidc/callback
OIDC_CLIENT_ID: your-client-id
OIDC_CLIENT_SECRET: your-client-secret
OIDC_ISSUER_URI: https://your-box.heiyu.space/sys/oauth
```

镜像可选 `ghcr.io/zerokaze420/bitmagnet-rs:latest` 或 `docker.io/erfu81856/bitmagnet-rs:0.2.9`。

## 懒猫微服 LPK

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

已发布镜像：`docker.io/erfu81856/bitmagnet-rs:0.2.9`，数据库使用官方镜像 `postgres:16-alpine`。已配置懒猫微服 OIDC 回调 `/auth/oidc/callback`，安装后访问 `https://bitmagnet-rs.<微服域名>` 自动走统一登录。

## 自动发布镜像

推送 `main` 或 `v*.*.*` 标签时，GitHub Actions 自动构建并推送 GHCR 镜像：

- `ghcr.io/zerokaze420/bitmagnet-rs:latest`
- `ghcr.io/zerokaze420/bitmagnet-rs:<version>`

## 性能测试

### 测试条件

除特别说明外，DHT 纯爬虫基准均在该环境执行：

- 远端测试机：`<bench-host>`（Proxmox 虚拟机）
- 规格：1 vCPU / 512 MiB 内存 / Debian 12
- 无数据库、无 HTTP/WebUI、无分类器，纯 DHT crawl
- 真实公网 DHT 网络
- `scaling_factor=10`
- 标准时长：**120s**

关于 90s 与 120s 的差别：迭代过程中为了快速反馈大量使用了 90s 测试；90s 结果受启动爬升、短时网络波动影响更大，同一个配置下 90s 与 120s 的条/s 可能明显不同，不能直接混用。验收和横向比较统一使用新的 120s 实测；即使是 120s，单次结果也会随 DHT 节点、peer 可达性和网络状况波动，比较时应保持相同命令、相同主机和相同配置。

### 标准命令

```bash
./dist/bitmagnet-bench-linux-amd64 crawl \
  --duration-secs 120 \
  --scaling-factor 10 \
  --report-interval-secs 20 \
  --json
```

常用参数：

| 参数 | 默认值 | 说明 |
|---|---:|---|
| `--duration-secs` | `120` | 抓取测试时长（秒） |
| `--scaling-factor` | `10` | 爬虫并发扩展系数 |
| `--report-interval-secs` | `10` | 时间序列采样间隔（秒） |
| `--listen` | `0.0.0.0:3334` | DHT UDP 监听地址 |
| `--allow-ipv6` | 关闭 | 是否启用 IPv6 节点/peer |
| `--bootstrap` | 内置节点 | 逗号分隔的 bootstrap 节点，覆盖默认列表 |
| `--metadata-timeout-ms` | `6000` | 元数据 peer 请求超时 |
| `--meta-info-timeout-ms` | `15000` | 单个 info_hash 元数据总预算 |
| `--dht-query-timeout-ms` | `4000` | DHT 查询超时 |
| `--json` | 关闭 | 输出完整 JSON（包含计数器、样本和时间序列） |

`bitmagnet-bench` 不内嵌 Web 前端资源，不会请求 `/webui/assets`，因此测到的是核心爬虫吞吐，不包含浏览器/前端开销。

### 优化历程里程碑

以下是同一台远端测试机上的真实 DHT 抓取结果（`scaling_factor=10`）：

| 阶段 | 主要改动 | 时长 | 速率（条/s） | 备注 |
|---|---|---:|---:|---|
| 基线 | 完整应用前的初始真实基线 | 120s | 2.16 | 起始基线 |
| 1 | metadata 并发、get_peers 回退、非阻塞 hash 投递 | 90s | 5.74 | 首批优化 |
| 2 | 独立采样信号量、KTable 节点去重、满表前置检查 | 90s | 6.18 | 发现节点池/调度瓶颈 |
| 3 | 全链路并发扩展与 metadata 并发提升 | 90s | 13.44 | 吞吐大幅提升 |
| 4 | 并发提升到 850 级、缓存/队列扩容 | 90s | 17.00 | 接近 1,000 条/分 |
| 5 | 私有/非法/IPv6 peer 过滤与阶段计数器 | 90s | 17.45 | 继续稳定提升 |
| 6 | 缓存排序修复、采样间隔与节点池调整 | 120s | 19.61 | 首次 120s 超过 1,000 条/分 |
| 7 | peer connect timeout 800ms、metadata 重试、去重统计 | 90s | 23.87 | peer 连接失败管理 |
| 8 | UDP `SO_RCVBUF=8MB` 消除接收缓冲丢包、启动爬升优化 | 90s | 28.13 | 发现并修复 RcvbufErrors |
| 9 | KTable `NODES_K=640`、采样节点池扩大、间隔调整 | 90s | 31.25 | 减少重复采样 |
| 10 | 最终 120s 验收 | **120s** | **32.95** | **3,954 条 / 120s ≈ 1,977 条/分，CPU 63%，RSS 113 MB** |

最终 120s 实测的关键资源：1 vCPU 上 CPU 约 63%，进程峰值 RSS 约 113 MB，主机网络接收约 2.7 MiB/s；结果中 `unique_torrents=3954`，没有重复计数。

### 与官方/社区数据对照

- bitmagnet 官方 FAQ：典型场景约 **100–1,000 条/分**（约 1.7–16.7 条/s）
- bitmagnet 作者自述：约 **5k torrents/hour ≈ 1.4 条/s**
- Hacker News 社区实测：约 **1–2 条/s**

本项目在 1C/512M 远端机上，纯 crawl（无数据库/HTTP/WebUI）的单次 120s 实测为 **32.95 条/s ≈ 1,977 条/分**。需要注意硬件、网络出口、peer 可达性和测试口径不同，这些数据只能作为量级参考，不是严格基准复现。

### 注意事项

- 90s 与 120s 结果不可直接比较：90s 更容易受到前 15–30s 冷启动爬升和短时 DHT 波动影响。
- 单次结果存在明显波动，同一配置在不同时间可能相差数条/s；至少连续两次 120s 才有较好的稳定性参考。
- 上述数字是**纯 crawl**结果，不包含 PostgreSQL 写入、HTTP/GraphQL/Torznab 服务、内嵌 WebUI、分类器和队列处理的端到端成本。
- 真实 DHT 结果取决于公网连通性、上游节点响应、peer 存活率、运营商 NAT/限流；不同主机、IP、时段差异会很大。

### 完整应用端到端实测（1C/512M）

在同一台 `<bench-host>`（1 vCPU / 512 MiB / Debian 12）上，不用 Docker，使用原生方式测试完整应用：

- PostgreSQL 15（apt 安装，调低 `shared_buffers` 等参数以适配 512 MiB）
- `bitmagnet worker run --keys=http_server,dht_crawler`
- 内嵌 WebUI + HTTP API + DHT crawler

结果为：

- 启动约 **5.1 秒**（含 30 个 migration 和 HTTP 监听就绪）
- `/webui/`、`/status`、`/metrics`、`/graphql`（POST health）、`/torznab/api?t=caps` 全部返回 **HTTP 200**
- 约 **4 分钟**入库 **3,963 torrents**（同时写入 tens of thousands torrent files）
- 1 vCPU 基本跑满，包含 PostgreSQL/autovacuum 后 CPU 饱和
- 应用 RSS 约 **74 MB → 196 MB**，主机可用内存最低约 190–230 MB，未发生 OOM
- 出现 PostgreSQL 慢语句告警（1–2.7s），端到端吞吐明显低于纯 crawl 基准

### 性能测试脚本

两个脚本都在 `scripts/`，并已加可执行权限。

#### `scripts/dht-bench.sh`

按标准参数运行真实 DHT crawl 基准，默认：

```text
--duration-secs 120 --scaling-factor 10 --report-interval-secs 20 --json
```

结果同时打印到 stdout 并保存为 JSON（默认 `bench-results/dht-bench-<timestamp>.json`）：

```bash
# 标准 120s
scripts/dht-bench.sh

# 传参覆盖默认值
scripts/dht-bench.sh --duration-secs 90 --scaling-factor 10
scripts/dht-bench.sh --duration-secs 120 --metadata-timeout-ms 6000 --dht-query-timeout-ms 4000

# 指定输出文件或二进制
OUT_FILE=bench-results/run.json scripts/dht-bench.sh
BITMAGNET_BENCH=/path/to/bitmagnet-bench scripts/dht-bench.sh
```

#### `scripts/dht-bench-observe.sh`

在 bench 运行期间从 `/proc` 每 N 秒采样目标进程的 CPU、RSS、fd 数和网络收发，输出 CSV 时间序列：

```bash
# 观察指定 PID，每 5 秒采样，持续 130 秒
scripts/dht-bench-observe.sh --pid <pid> --interval 5 --duration 130

# 自动探测正在运行的 bitmagnet-bench crawl / bitmagnet 进程
scripts/dht-bench-observe.sh --interval 5 --duration 130

# 后台运行 bench 并同时观测
./dist/bitmagnet-bench-linux-amd64 crawl \
  --duration-secs 120 --scaling-factor 10 --report-interval-secs 20 --json \
  > /tmp/dht-bench.json &
BENCH_PID=$!
scripts/dht-bench-observe.sh --pid "$BENCH_PID" --interval 5 --duration 130
wait "$BENCH_PID"
```

CSV 列：

```text
timestamp,elapsed_s,rss_kb,cpu_percent,fd_count,net_rx_bytes,net_tx_bytes,net_rx_bps,net_tx_bps
```

说明：CPU 来自 `/proc/<pid>/stat` 的 utime+stime 差值；RSS 来自 `/proc/<pid>/status` 的 `VmRSS`；fd 数统计 `/proc/<pid>/fd`；网络收发来自 `/proc/<pid>/net/dev` 非 loopback 接口汇总（属于网络命名空间总量，不是严格单进程网络流量）。

### 离线核心微基准与 HTTP 可观测性压测

`bitmagnet-bench` 还提供不访问公网 DHT 的离线协议微基准，以及不加载前端资源的 HTTP 可观测性/API 压测。

离线核心微基准：

```bash
./dist/bitmagnet-bench-linux-amd64 protocol --iterations 2000
./dist/bitmagnet-bench-linux-amd64 protocol --iterations 2000 --json
```

HTTP 可观测性/API 压测（仅请求 `/status`、`/metrics`、`/torznab/api?t=caps`、`/graphql`，不请求 `/webui/`）：

```bash
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --requests 200 --concurrency 16
# 可附带目标进程 PID 采集 RSS 峰值，或输出 JSON
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --pid <bitmagnet_pid> --json
# 需要登录态时
./dist/bitmagnet-bench-linux-amd64 api --url http://127.0.0.1:3333 --token <session-token>
```

构建 `bitmagnet-bench`：

```bash
cargo build --release --bin bitmagnet-bench
cp target/release/bitmagnet-bench dist/bitmagnet-bench-linux-amd64
```

### 参考链接

- [bitmagnet FAQ](https://bitmagnet.io/faq.html)
- [upstream bitmagnet repository](https://github.com/bitmagnet-io/bitmagnet)
- [GitHub issue #433: node deduplication (+80%)](https://github.com/bitmagnet-io/bitmagnet/issues/433)
- [Hacker News discussion](https://news.ycombinator.com/item?id=37777347)

## 测试

```bash
cargo test
```

## License

MIT. 基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 bitmagnet。
