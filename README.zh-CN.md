# bitmagnet-rs

[English](./README.md) | 简体中文

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](#license)
[![最新版本](https://img.shields.io/github/v/release/zerokaze420/bitmagnet-rs?label=release&sort=semver)](https://github.com/zerokaze420/bitmagnet-rs/releases/latest)
[![Rust 2021](https://img.shields.io/badge/Rust-2021-orange?logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![GHCR 镜像](https://img.shields.io/badge/ghcr.io-bitmagnet--rs-blue?logo=docker&logoColor=white)](https://github.com/zerokaze420/bitmagnet-rs/pkgs/container/bitmagnet-rs)

Rust 版 bitmagnet-ng 后端：包含 DHT 爬虫、BEP 9 元数据抓取、PostgreSQL 存储、Torznab/GraphQL/HTTP API，以及内嵌 React Web UI。

> **Alpha 提示：** 本项目目前处于 **Alpha** 阶段，仅经过部分线上验证（alpha, partially validated in production）。协议、API 和配置仍可能变化，生产使用请谨慎。线上验证 benchmark 记录见 [docs/benchmark.md](./docs/benchmark.md) 和 [docs/optimization-history.md](./docs/optimization-history.md)。

> **Vibe Coding 说明：** 本项目采用 Vibe Coding 方式开发，主要由 AI coding agent 编写，人类负责审查、测试与发布。详见 [CONTRIBUTING.zh-CN.md](./CONTRIBUTING.zh-CN.md)。

## 快速开始

```bash
docker compose up -d
```

启动后即可使用应用、PostgreSQL 以及内嵌 Web UI/API。部署、配置、源码构建、LPK 打包与接口说明见 [部署与配置文档](./docs/deployment.md) 和 [文档首页](https://zerokaze420.github.io/bitmagnet-rs/)。

## 链接

- [文档首页（GitHub Pages）](https://zerokaze420.github.io/bitmagnet-rs/)
- [性能测试](./docs/benchmark.md)
- [优化历程](./docs/optimization-history.md)
- [部署与配置](./docs/deployment.md)
- [贡献指南](./CONTRIBUTING.zh-CN.md)
- [License](#license)

## License

MIT。基于 [bitmagnet-ng](https://github.com/bitmagnet-ng/bitmagnet-ng) / 上游 [bitmagnet](https://github.com/bitmagnet-io/bitmagnet)。
