FROM oven/bun:1-alpine AS webui-builder
WORKDIR /src/webui
COPY webui/package.json webui/bun.lock ./
RUN PUPPETEER_SKIP_DOWNLOAD=true bun install --frozen-lockfile
COPY webui ./
RUN bun run build

FROM rust:1.98-alpine3.24 AS build
RUN apk add --no-cache musl-dev gcc g++
WORKDIR /src
COPY Cargo.toml Cargo.lock build.rs ./
COPY src ./src
COPY benches ./benches
COPY tests ./tests
COPY migrations ./migrations
COPY graphql ./graphql
COPY assets ./assets
COPY webui/package.json ./webui/package.json
COPY --from=webui-builder /src/webui/dist ./webui/dist
RUN cargo build --release --bin bitmagnet

FROM alpine:3.24
LABEL org.opencontainers.image.title="bitmagnet-rs"
LABEL org.opencontainers.image.description="Rust port of bitmagnet-ng backend"
LABEL org.opencontainers.image.licenses="MIT"
RUN apk add --no-cache ca-certificates curl tzdata \
    && addgroup -g 1000 -S bitmagnet \
    && adduser -u 1000 -S -G bitmagnet -h /home/bitmagnet bitmagnet \
    && mkdir -p /home/bitmagnet/.config/bitmagnet /home/bitmagnet/.local/share/bitmagnet \
    && chown -R bitmagnet:bitmagnet /home/bitmagnet
ENV MALLOC_ARENA_MAX=2 \
    MALLOC_TRIM_THRESHOLD_=131072
COPY --from=build /src/target/release/bitmagnet /usr/bin/bitmagnet
EXPOSE 3333 3334/tcp 3334/udp
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["curl", "-fsS", "http://127.0.0.1:3333/status"]
ENTRYPOINT ["bitmagnet"]
