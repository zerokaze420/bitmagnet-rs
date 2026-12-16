# bitmagnet-rs

[English](./README.en.md) | [简体中文](./README.md)

Rust port of the bitmagnet-ng backend: DHT crawler, BEP 9 metadata fetching, BEP 33 scrape, content classification, PostgreSQL storage, Torznab/GraphQL/HTTP API, and an embedded React Web UI.

## Features

- DHT BEP 5/32/33/51, routing table, responder/client, concurrent metadata fetching and filtering
- PostgreSQL migrations compatible with bitmagnet-ng (goose-style version table), classifier, `torrent_contents` persistence, and blocking manager
- `/status`, `/metrics`, `/graphql`, `/torznab/api`, `/import`, `/webui`
- Native OIDC login (`/auth/oidc/login` and `/auth/oidc/callback`) and LPK V2 LazyCat application configuration

## Build

```bash
cd webui && bun install --frozen-lockfile && bun run build && cd ..
cargo build --release
cp target/release/bitmagnet dist/bitmagnet-linux-amd64
```

## Run

```bash
cargo run --release -- worker run --keys=http_server,dht_crawler \
  --database-url "postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable"
```

Open `http://localhost:3333/webui/`.

## Docker Compose / LazyCat LPK

```bash
docker compose up -d
```

Default configuration is in [`docker-compose.yml`](./docker-compose.yml); configure OIDC environment variables under `bitmagnet.environment`. LPK packaging and installation:

```bash
lzc-cli project release -f lzc-build.yml -o dist-lpk/application.lpk
lzc-cli lpk install dist-lpk/application.lpk --apk n
```

## Performance

On a 1C/512M remote host, a pure DHT crawl (120s, `scaling_factor=10`) reached **32.95 torrents/s ≈ 1,977 torrents/min**, about 15x the 2.16 torrents/s baseline. See [docs/benchmark.en.md](./docs/benchmark.en.md) for test conditions, full data, scripts, and end-to-end results; see [docs/optimization-history.en.md](./docs/optimization-history.en.md) for optimization milestones.

## Tests

```bash
cargo test
```

See [docs/benchmark.en.md](./docs/benchmark.en.md) for benchmark details and test scripts.

## License

MIT. Based on [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / upstream bitmagnet.
