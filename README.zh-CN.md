# bitmagnet-rs

[English](./README.md) | 简体中文

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)
[![最新版本](https://img.shields.io/github/v/release/zerokaze420/bitmagnet-rs?label=release&sort=semver)](https://github.com/zerokaze420/bitmagnet-rs/releases/latest)
[![Rust 2021](https://img.shields.io/badge/Rust-2021-orange?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![GHCR 镜像](https://img.shields.io/badge/ghcr.io-bitmagnet--rs-blue?logo=docker&logoColor=white)](https://github.com/zerokaze420/bitmagnet-rs/pkgs/container/bitmagnet-rs)

> **Alpha 提示：** 本项目目前处于 **Alpha** 阶段，仅经过部分线上验证（alpha, partially validated in production）。协议、API 和配置仍可能发生变化，生产使用请谨慎。线上验证的 benchmark 记录目前保存在 [docs/benchmark.md](./docs/benchmark.md) 和 [docs/optimization-history.md](./docs/optimization-history.md)。

Rust 版 bitmagnet-ng 后端：包含 DHT 爬虫、BEP 9 元数据抓取、BEP 33 scrape、内容分类、PostgreSQL 存储、Torznab/GraphQL/HTTP API，以及内嵌 React Web UI。

## 目录

- [概览](#概览)
- [功能](#功能)
- [快速开始（Docker Compose）](#快速开始docker-compose)
- [从源码构建](#从源码构建)
- [配置](#配置)
- [LPK（懒猫微服）](#lpk懒猫微服)
- [性能](#性能)
- [Vibe Coding 说明](#vibe-coding-说明)
- [测试](#测试)
- [文档](#文档)
- [贡献](#贡献)
- [License](#license)

## 概览

`bitmagnet-rs` 是一个用 Rust 编写的自托管 BitTorrent DHT 爬虫与搜索后端。它通过Mainline DHT 主网 发现 info hash，从 peer 获取元数据，进行分类后写入 PostgreSQL，并通过 GraphQL、Torznab 与内嵌 Web UI 提供搜索和集成接口。

项目定位为可直接替换的 Rust 后端，PostgreSQL 迁移与 bitmagnet-ng 表结构兼容。

## 功能

- DHT BEP 5/32/33/51：路由表、responder/client、元数据并发竞速与 peer 过滤
- 兼容 bitmagnet-ng 的 PostgreSQL 迁移（goose 风格版本表）、分类器、`torrent_contents` 入库与 blocking manager
- HTTP 接口：`/status`、`/metrics`、`/graphql`、`/torznab/api`、`/import`、`/webui`
- 内嵌 React Web UI，直接由二进制提供，无需单独的前端进程
- 原生 OIDC 登录（`/auth/oidc/login` 与 `/auth/oidc/callback`）及本地账号支持
- LazyCat LPK V2 打包，支持懒猫微服私有化一键部署
- 独立 `bitmagnet-bench` CLI，用于离线核心微基准、HTTP 可观测性接口压测与真实 DHT 爬虫吞吐测试

## 快速开始（Docker Compose）

使用 Docker Compose 启动完整应用（含 PostgreSQL 和内嵌 Web UI）：

```bash
docker compose up -d
```

然后打开 `http://localhost:3333/webui/`。

默认配置见 [`docker-compose.yml`](./docker-compose.yml)：

- 应用暴露 `3333/tcp` 用于 HTTP/WebUI/API，`3334/udp` 用于 DHT。
- PostgreSQL 数据持久化到 `postgres-data` 卷。
- 默认镜像为 `ghcr.io/zerokaze420/bitmagnet-rs:latest`，同时发布版本标签，例如 `ghcr.io/zerokaze420/bitmagnet-rs:0.2.10`。
- 应用和 PostgreSQL 均配置了 healthcheck。

停止服务使用 `docker compose down`（只有需要删除 PostgreSQL 数据卷时才加 `-v`）。

## 从源码构建

前置依赖：Rust（stable 工具链）、Bun；本地运行还需要 Docker 或 PostgreSQL。

```bash
# 1) 构建 Web UI；产物进入 webui/dist 并嵌入二进制
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# 2) 构建 release 二进制：bitmagnet 和 bitmagnet-bench
cargo build --release --bins

# 可选：准备独立应用二进制
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

直接运行后端（需要可访问的 PostgreSQL）：

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable"
```

然后打开 `http://localhost:3333/webui/`。

## 配置

应用通过环境变量和命令行参数进行配置；Docker Compose 文件提供了最小可用配置。

### 环境变量

| 变量 | 默认值 / 示例 | 说明 |
|---|---|---|
| `DATABASE_URL` | `postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable` | PostgreSQL 连接串 |
| `RUST_LOG` | `info` | `tracing-subscriber` 日志过滤级别 |
| `MALLOC_ARENA_MAX` | `2`（小内存主机推荐） | 限制 glibc allocator arena 数量 |
| `MALLOC_TRIM_THRESHOLD_` | `131072`（推荐） | 促使 allocator 归还内存 |
| `OIDC_REDIRECT_PATH` | `/auth/oidc/callback` | OIDC 回调路径 |
| `OIDC_CLIENT_ID` | `<client-id>` | OIDC 客户端 ID |
| `OIDC_CLIENT_SECRET` | `<client-secret>` | OIDC 客户端密钥 |
| `OIDC_ISSUER_URI` | `<issuer-url>` | OIDC Issuer 地址 |
| `OIDC_AUTH_URI` / `OIDC_TOKEN_URI` / `OIDC_USERINFO_URI` | 可选 | 当 OIDC 提供方未提供标准 discovery 端点时手动覆盖端点 |

OIDC 可在 `docker-compose.yml` 的 `bitmagnet.environment` 中取消注释并填写相应变量，或直接设置环境变量。

### Worker 参数

| 参数 | 默认值 | 说明 |
|---|---|---|
| `--keys` | `http_server,dht_crawler` | 逗号分隔的 worker 列表 |
| `--all` | 关闭 | 运行全部内置 worker（`http_server`、`dht_crawler`） |
| `--database-url` | `DATABASE_URL` 或本地默认值 | PostgreSQL 连接串 |
| `--http-listen` | `:3333` | HTTP 监听地址 |
| `--dht-listen` | `0.0.0.0:3334` | DHT UDP 监听地址 |
| `--scaling-factor` | `10` | 爬虫并发扩展系数 |
| `--allow-ipv6` | 关闭 | 是否启用 IPv6 节点/peer |
| `--bootstrap` | 内置列表 | 逗号分隔的 bootstrap 节点，覆盖默认列表 |

## LPK（懒猫微服）

构建并安装懒猫微服 LPK 包：

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

LPK 打包了应用和 PostgreSQL，数据持久化在 `/lzcapp/var` 下，并配置 OIDC 回调 `/auth/oidc/callback`。安装完成后打开懒猫微服分配的应用域名，使用平台账号登录。

## 性能

性能测试在单台 1 vCPU / 512 MiB 主机上以纯 DHT crawl 方式运行：不启用数据库、HTTP 服务或 Web UI，使用真实公网 DHT 和 `scaling_factor=10`。

| 测试 | 结果 |
|---|---:|
| 120s 纯 DHT crawl（真实 DHT） | **32.95 条/s ≈ 1,977 条/分** |
| 相对 2.16 条/s 初始基线提升 | **约 15 倍** |
| 5 小时长跑均速 | **11.69 条/s = 701 条/分** |

120s 短测衡量核心爬虫峰值吞吐；5 小时长跑显示随着重复 hash 占比升高，吞吐会缓慢衰减，但采样本身仍持续运行。完整测试条件、计数器、图表和公开数据对比见 [docs/benchmark.md](./docs/benchmark.md)（英文：[docs/benchmark.en.md](./docs/benchmark.en.md)）；优化历程及被回退的实验见 [docs/optimization-history.md](./docs/optimization-history.md)（英文：[docs/optimization-history.en.md](./docs/optimization-history.en.md)）。文档索引见 [docs/index.md](./docs/index.md)。

性能测试工具：

- `scripts/dht-bench.sh`：运行标准真实 DHT crawl 基准并保存 JSON 结果。
- `scripts/dht-bench-observe.sh`：从 `/proc` 采样 CPU、RSS、fd 数和网络计数，输出 CSV 时间序列。
- `bitmagnet-bench protocol`：离线核心微基准；`bitmagnet-bench api`：不加载前端资源的 HTTP 可观测性/API 压测。

## Vibe Coding 说明

本项目采用 **Vibe Coding** 方式开发：大部分实现由 AI coding agent 编写，人类负责代码审查、测试、性能基准维护与发布。代码通过仓库中的测试套件和性能基准进行验证，而不是仅凭口头说明；所有改动都应通过 CI/测试，并在文档记录的基准条件下评估。欢迎贡献，但提交 PR 前请先阅读 [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md)。

## 测试

运行测试套件：

```bash
cargo test
# 贡献者常用的快速库测试
cargo test --lib
```

涉及性能的改动，请按 [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md) 和 [docs/benchmark.md](./docs/benchmark.md) 中的性能测试流程执行。

## 文档

- [文档索引](./docs/index.md)
- [性能测试与结果](./docs/benchmark.md)（[English](./docs/benchmark.en.md)）
- [优化历程与测试脚本](./docs/optimization-history.md)（[English](./docs/optimization-history.en.md)）
- [贡献指南](./CONTRIBUTING.zh-CN.md)（[English](./CONTRIBUTING.md)）
- [AGENTS.md](./AGENTS.md) — 内部 Agent 工作准则

## 贡献

提交 Pull Request 前请先阅读 [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md)。其中说明了必需的测试、构建检查、中英文文档同步、commit 规范，以及爬虫改动必须执行的性能测试流程。

## License

MIT。基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 [bitmagnet](https://github.com/bitmagnet-io/bitmagnet)。
