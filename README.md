# bitmagnet-rs

Rust port of the bitmagnet-ng backend: dual-stack DHT crawler, BEP 9 metadata fetcher,
BEP 33 scrape, classifier, PostgreSQL storage, HTTP API, GraphQL, Torznab and embedded React Web UI.

## Features

- DHT protocol: BEP 5 / 32 / 33 / 43 / 44 / 51 fields, Kademlia routing table, responder and client
- BEP 9 `ut_metadata` requester with concurrent peer racing and failed-peer cache
- Pre-persistence metadata filtering (deceptive executables, size bait, invalid UTF-8)
- PostgreSQL schema compatible with bitmagnet-ng migrations (goose-style version table)
- Content classifier and `torrent_contents` persistence
- HTTP server: `/status`, `/metrics`, `/graphql`, `/torznab/api`, `/import`, `/webui`
- Embedded React Web UI built from `webui/` into `webui/dist` and compiled into the binary

## Build

```bash
# Optional: rebuild the Web UI (requires Bun)
cd webui
bun install --frozen-lockfile
bun run build

# Build release binary with embedded Web UI
cargo build --release
```

## Run

```bash
# DHT node only
cargo run --release -- dht --listen 0.0.0.0:3334

# Crawl and persist to PostgreSQL
cargo run --release -- crawl --database-url "postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable"

# Drop-in worker entrypoint (HTTP + DHT crawler)
DATABASE_URL="postgres://bitmagnet:bitmagnet@localhost:5432/bitmagnet?sslmode=disable" \
  cargo run --release -- worker run --keys=http_server,dht_crawler
```

Open `http://localhost:3333/webui/`.

## Docker

```bash
docker build -t bitmagnet-rs .
docker run --rm -p 3333:3333 -p 3334:3334/udp -e DATABASE_URL="postgres://..." bitmagnet-rs
```

## Test

```bash
cargo test
```

## License

MIT. Derived from [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / upstream bitmagnet.
