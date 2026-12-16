# bitmagnet-rs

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

## 性能与可观测性 CLI（无前端开销）

提供独立编译的精简 CLI `bitmagnet-bench`，不内嵌/加载 Web 前端资源，适合性能回归和可观测性接口压测。发布包位于 `dist/bitmagnet-bench-linux-amd64`。

离线核心微基准（不访问网络、不需要数据库）：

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

构建：

```bash
cargo build --release --bin bitmagnet-bench
cp target/release/bitmagnet-bench dist/bitmagnet-bench-linux-amd64
```

## 测试

```bash
cargo test
```

## License

MIT. 基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 bitmagnet。
