# bitmagnet-rs

English | [简体中文](./README.zh-CN.md)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)
[![Latest release](https://img.shields.io/github/v/release/zerokaze420/bitmagnet-rs?label=release&sort=semver)](https://github.com/zerokaze420/bitmagnet-rs/releases/latest)
[![Rust 2021](https://img.shields.io/badge/Rust-2021-orange?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![GHCR image](https://img.shields.io/badge/ghcr.io-bitmagnet--rs-blue?logo=docker&logoColor=white)](https://github.com/zerokaze420/bitmagnet-rs/pkgs/container/bitmagnet-rs)

Rust port of the bitmagnet-ng backend: DHT crawler, BEP 9 metadata fetching, PostgreSQL storage, Torznab/GraphQL/HTTP API, and an embedded React Web UI.

> **Alpha:** This project is in **Alpha** and has only been **partially validated in production** (alpha, partially validated in production). Protocols, APIs, and configuration may still change; use in production with caution. Online-validation benchmark records live in [docs/benchmark.en.md](./docs/benchmark.en.md) and [docs/optimization-history.en.md](./docs/optimization-history.en.md).

> **Vibe Coding:** This project is developed with Vibe Coding — mostly written by AI coding agents, with human review, testing, and releases. See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Quick Start

```bash
docker compose up -d
```

That starts the application, PostgreSQL, and the embedded Web UI/API. For deployment, configuration, source build, LPK packaging, and endpoints, see the [Deployment & Configuration guide](./docs/deployment.en.md) and the [Docs home](https://zerokaze420.github.io/bitmagnet-rs/).

## Links

- [Docs home (GitHub Pages)](https://zerokaze420.github.io/bitmagnet-rs/)
- [Performance benchmark](./docs/benchmark.en.md)
- [Optimization history](./docs/optimization-history.en.md)
- [Deployment & Configuration](./docs/deployment.en.md)
- [Contributing](./CONTRIBUTING.md)
- [License](#license)

## License

MIT. Based on [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / upstream [bitmagnet](https://github.com/bitmagnet-io/bitmagnet).
