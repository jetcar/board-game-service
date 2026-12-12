FROM rust:1.83-slim AS builder
WORKDIR /app

COPY Cargo.toml ./
RUN mkdir src && echo "fn main() {}" > src/main.rs && cargo build --release && rm -rf src

COPY src ./src
RUN touch src/main.rs && cargo build --release

FROM gcr.io/distroless/cc-debian12
COPY --from=builder /app/target/release/boardgame-relay /usr/local/bin/boardgame-relay
ENV PORT=8080
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/boardgame-relay"]
