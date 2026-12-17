# 部署与配置

[简体中文](./deployment.md) | [English](./deployment.en.md)

本文说明 `bitmagnet-rs` 的快速开始、Docker Compose、配置项、从源码构建、LazyCat LPK 打包安装以及 WebUI/API 入口。性能测试和优化历程见 [benchmark.md](./benchmark.md) 与 [optimization-history.md](./optimization-history.md)。

## 快速开始（Docker Compose）

```bash
docker compose up -d
```

默认配置见仓库根目录的 [`docker-compose.yml`](../docker-compose.yml)：

| 项目 | 默认值 |
|---|---|
| WebUI / API | `http://localhost:3333/webui/` |
| HTTP 监听 | `3333/tcp` |
| DHT 监听 | `3334/udp` |
| PostgreSQL | Compose 内部服务 `postgres`，端口 `5432` |
| 数据持久化 | `postgres-data` Docker 卷 |
| 默认镜像 | `ghcr.io/zerokaze420/bitmagnet-rs:latest`（也可使用版本标签，如 `:0.2.10`） |

应用和 PostgreSQL 均配置了 healthcheck。停止服务：

```bash
docker compose down
```

只有需要删除 PostgreSQL 数据时才使用 `docker compose down -v`。

## 配置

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
| `OIDC_AUTH_URI` / `OIDC_TOKEN_URI` / `OIDC_USERINFO_URI` | 可选 | 提供方未提供标准 discovery 端点时手动覆盖端点 |

在 `docker-compose.yml` 的 `bitmagnet.environment` 中取消注释并填写 OIDC 配置，或直接通过环境变量传入。请勿在公开仓库中提交真实凭据或内部地址。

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

## 从源码构建

前置依赖：Rust（stable）、Bun；本地运行还需要 Docker 或 PostgreSQL。

```bash
# 1) 构建 Web UI；产物进入 webui/dist 并嵌入二进制
cd webui && bun install --frozen-lockfile && bun run build && cd ..

# 2) 构建 release 二进制
cargo build --release --bins
```

构建产物位于 `target/release/`：

- `target/release/bitmagnet`：主程序
- `target/release/bitmagnet-bench`：性能基准与观测 CLI

可选：准备独立应用二进制。

```bash
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

直接运行后端：

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://<user>:<password>@localhost:5432/bitmagnet?sslmode=disable"
```

打开 `http://localhost:3333/webui/`。运行测试：

```bash
cargo test --lib
cargo test
```

## LPK（懒猫微服）

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

LPK 使用 [`lzc-manifest.yml`](../lzc-manifest.yml) 与 [`package.yml`](../package.yml) 配置：

- 打包应用与 PostgreSQL 服务
- 数据持久化在 `/lzcapp/var` 下
- OIDC 回调路径为 `/auth/oidc/callback`
- 安装后通过懒猫微服分配的应用域名访问，并使用平台账号登录

## WebUI 与 API 入口

| 路径 | 说明 |
|---|---|
| `/webui/` | 内嵌 React Web UI |
| `/status` | 健康状态与版本信息 |
| `/metrics` | Prometheus 文本指标 |
| `/graphql` | GraphQL API（`POST` 查询） |
| `/torznab/api` | Torznab API（如 `?t=caps`、搜索） |
| `/torznab/{profile}/api` | 指定 profile 的 Torznab API |
| `/import` | 导入接口 |
| `/auth/oidc/login`、`/auth/oidc/callback` | OIDC 登录与回调 |
| `/auth/me`、`/auth/providers`、`/auth/logout` | 认证状态与登出 |

健康检查命令：

```bash
bitmagnet healthcheck
```

更多内容：

- [性能测试与结果](./benchmark.md)
- [优化历程](./optimization-history.md)
- [贡献指南](../CONTRIBUTING.zh-CN.md)
