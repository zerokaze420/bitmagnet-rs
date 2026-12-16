# bitmagnet-rs

[简体中文](./README.md) | [English](./README.en.md)

Rust 版 bitmagnet-ng 后端：DHT 爬虫、BEP 9 元数据抓取、BEP 33 scrape、内容分类、PostgreSQL 存储、Torznab/GraphQL/HTTP API，以及内嵌 React Web UI。

## 功能

- DHT BEP 5/32/33/51、路由表、responder/client、元数据并发竞速与过滤
- PostgreSQL 迁移兼容 bitmagnet-ng（goose 风格版本表）、分类器、`torrent_contents` 入库与 blocking manager
- `/status`、`/metrics`、`/graphql`、`/torznab/api`、`/import`、`/webui`
- 原生 OIDC 登录（`/auth/oidc/login` 与 `/auth/oidc/callback`）及 LPK V2 懒猫微服应用配置

## 构建

```bash
cd webui && bun install --frozen-lockfile && bun run build && cd ..
cargo build --release
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

## 运行

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable"
```

打开 `http://localhost:3333/webui/`。

## Docker Compose / 懒猫微服 LPK

```bash
docker compose up -d
```

默认配置见 [`docker-compose.yml`](./docker-compose.yml)，OIDC 环境变量在 `bitmagnet.environment` 中配置。LPK 打包与安装：

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

## 性能

在 1C/512M 远端机上，纯 DHT crawl（120s、`scaling_factor=10`）单次实测 **32.95 条/s ≈ 1,977 条/分**，较基线 2.16 条/s 提升约 15 倍。测试条件、完整数据、脚本与端到端实测见 [docs/benchmark.md](./docs/benchmark.md)；优化里程碑见 [docs/optimization-history.md](./docs/optimization-history.md)。

## 测试

```bash
cargo test
```

性能基准细节与测试脚本见 [docs/benchmark.md](./docs/benchmark.md)。

## License

MIT. 基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 bitmagnet。
