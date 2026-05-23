# File Share

File Share 是一个小型文件分享工具。使用 Token 登录后可以上传文件，页面会生成公开下载链接和二维码；历史列表支持复制链接、查看二维码和删除文件；服务会按保留期自动清理过期文件。

开发细节见 [docs/development.md](docs/development.md)。

## 功能

- Token 登录，上传和管理接口需要 Bearer Token。
- 下载链接公开访问，适合复制链接或扫码下载。
- 单文件上传大小可配置，默认 100 MB。
- 历史列表展示未过期文件，支持复制、二维码和删除。
- 支持 SQLite、PostgreSQL、MySQL。
- 默认使用 SQLite，无需额外数据库服务。
- 前端构建产物会嵌入 Go 二进制。

## 配置

复制示例配置：

```bash
cp config.example.yaml config.yaml
```

默认 SQLite 配置：

```yaml
listen_addr: ":8080"
storage_dir: "./data"
database_driver: "sqlite"
database_url: "./data/file-share.sqlite3"
max_upload_mb: 100
tokens:
  - "your-shared-token-1"
cleanup:
  retention_days: 7
  hour: 3
  minute: 0
base_url: ""
```

`base_url` 为空时会从请求 Host 推断，支持 `X-Forwarded-Host` 和 `X-Forwarded-Proto`。

## 数据库

SQLite：

```yaml
database_driver: "sqlite"
database_url: "./data/file-share.sqlite3"
```

PostgreSQL：

```yaml
database_driver: "postgres"
database_url: "postgres://user:pass@host:5432/file_share?sslmode=disable"
```

MySQL：

```yaml
database_driver: "mysql"
database_url: "user:pass@tcp(localhost:3306)/file_share?charset=utf8mb4"
```

MySQL 也支持 URL 形式：

```yaml
database_driver: "mysql"
database_url: "mysql://user:pass@localhost:3306/file_share?charset=utf8mb4"
```

## 开发启动

后端：

```bash
go run . -c ./config.yaml
```

前端：

```bash
cd web
npm run dev
```

Vite 会把 `/api` 和 `/d` 代理到 `http://localhost:8080`。

## 构建

构建当前平台二进制：

```bash
./scripts/build.sh
```

输出：

```text
build/file-share
```

构建 Linux amd64：

```bash
TARGETS=linux/amd64 ./scripts/build.sh
```

构建 Linux arm64/aarch64：

```bash
TARGETS=linux/arm64 ./scripts/build.sh
```

一次构建多个平台：

```bash
TARGETS=linux/amd64,linux/arm64 ./scripts/build.sh
```

自定义输出目录和文件名：

```bash
OUTPUT_DIR=release OUTPUT_NAME=file-share TARGETS=linux/amd64,linux/arm64 ./scripts/build.sh
```

默认构建参数会使用 `-ldflags="-s -w"` 减小体积。需要调试符号时可以覆盖：

```bash
GO_LDFLAGS="" ./scripts/build.sh
```

## 运行

本机运行：

```bash
./build/file-share -c ./config.yaml
```

Linux arm64/aarch64 服务器运行：

```bash
./build/linux-arm64/file-share -c ./config.yaml
```

## 清理任务

服务启动时会立即执行一次过期文件清理，然后按配置的 UTC 时间每天执行一次。默认配置为每天 UTC 03:00 清理 7 天前的文件。

清理会删除磁盘文件和数据库记录。磁盘文件已经不存在时会视为已清理。
