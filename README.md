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

## Docker 部署

```bash
docker network create bitmagnet

docker run -d --name bitmagnet-db --network bitmagnet --restart unless-stopped \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=bitmagnet -e POSTGRES_USER=postgres \
  -v bitmagnet-pg:/var/lib/postgresql/data postgres:16-alpine

docker run -d --name bitmagnet --network bitmagnet --restart unless-stopped \
  -p 3333:3333 -p 3334:3334/udp \
  -e DATABASE_URL="postgres://postgres:postgres@bitmagnet-db:5432/bitmagnet?sslmode=disable" \
  -e RUST_LOG=info \
  docker.io/erfu81856/bitmagnet-rs:0.2.7 \
  worker run --all
```

打开 `http://localhost:3333/webui/`。如需使用懒猫 OIDC，可设置：

```bash
-e OIDC_REDIRECT_PATH=/auth/oidc/callback \
-e OIDC_CLIENT_ID=... -e OIDC_CLIENT_SECRET=... -e OIDC_ISSUER_URI=...
```

也可以使用 `ghcr.io/zerokaze420/bitmagnet-rs:latest`（由 GitHub Actions 自动构建）。

## 懒猫微服 LPK

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

已发布镜像：`docker.io/erfu81856/bitmagnet-rs:0.2.7`，数据库使用官方镜像 `postgres:16-alpine`。已配置懒猫微服 OIDC 回调 `/auth/oidc/callback`，安装后访问 `https://bitmagnet-rs.<微服域名>` 自动走统一登录。

## 自动发布镜像

推送 `main` 或 `v*.*.*` 标签时，GitHub Actions 自动构建并推送 GHCR 镜像：

- `ghcr.io/zerokaze420/bitmagnet-rs:latest`
- `ghcr.io/zerokaze420/bitmagnet-rs:<version>`

## 测试

```bash
cargo test
```

## License

MIT. 基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 bitmagnet。
