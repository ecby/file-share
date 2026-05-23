# 开发文档

## 项目目标

File Share 是一个内部文件分享工具。用户输入预共享 Token 后上传文件，上传完成后页面展示下载链接和二维码；历史列表展示未过期文件，支持复制链接、查看二维码和删除；服务按保留期自动清理过期文件。

下载链接公开访问，上传和管理接口需要 Bearer Token。

## 技术栈

后端：

- Go
- `github.com/go-chi/chi/v5`
- `database/sql`
- SQLite、PostgreSQL、MySQL
- `gopkg.in/yaml.v3`

前端：

- Vite
- React
- TypeScript
- Tailwind CSS
- shadcn/ui 风格组件
- `qrcode.react`

部署：

- 前端构建产物通过 `embed.FS` 打进 Go 二进制。
- 默认 SQLite，无需额外数据库服务。
- 构建脚本支持多平台输出。

## 目录结构

```text
.
├── config.example.yaml
├── docs/
│   └── development.md
├── internal/
│   ├── cleaner/
│   │   └── cleaner.go
│   ├── config/
│   │   └── config.go
│   ├── server/
│   │   ├── download.go
│   │   ├── files.go
│   │   ├── middleware.go
│   │   ├── server.go
│   │   ├── static.go
│   │   └── upload.go
│   ├── storage/
│   │   └── storage.go
│   └── store/
│       ├── store.go
│       └── store_test.go
├── scripts/
│   └── build.sh
├── web/
│   ├── src/
│   │   ├── components/
│   │   ├── lib/
│   │   └── pages/
│   └── package.json
├── go.mod
├── main.go
└── README.md
```

## 配置

配置文件通过 `-c` 参数指定，默认路径是 `./config.yaml`。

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

`database_driver` 支持：

- `sqlite`
- `postgres`
- `mysql`

`base_url` 为空时服务会从请求推断地址，优先使用 `X-Forwarded-Proto` 和 `X-Forwarded-Host`。

## 数据库 Schema

服务启动时自动创建表和索引。

逻辑字段：

```text
files
├── id
├── filename
├── size_bytes
├── mime_type
├── storage_path
└── created_at
```

不同数据库使用各自兼容的建表语句：

- SQLite 使用 `TEXT`、`INTEGER`、`TIMESTAMP`
- PostgreSQL 使用 `TEXT`、`BIGINT`、`TIMESTAMPTZ`
- MySQL 使用 `VARCHAR(36)`、`TEXT`、`BIGINT`、`DATETIME(6)`

保留期过滤在 Go 侧计算 cutoff 时间，避免在业务查询中散落数据库特定 interval 语法。

## 文件存储

上传文件保存在 `storage_dir` 下。

磁盘文件名：

```text
<uuid><原始扩展名>
```

数据库保留原始文件名，下载时通过 `Content-Disposition` 恢复文件名。

上传保存流程：

1. 使用 `r.MultipartReader()` 读取 multipart 流。
2. 使用 `http.MaxBytesReader` 限制请求体。
3. 文件内容先写入临时文件。
4. 写完后通过 `os.Rename` 落到最终路径。
5. 元数据写入数据库。
6. 如果数据库写入失败，会删除已落盘文件。

## HTTP API

### `POST /api/auth/verify`

鉴权：Bearer Token

返回：

- `204` Token 有效
- `401` Token 无效

### `POST /api/upload`

鉴权：Bearer Token

请求：

- `multipart/form-data`
- 文件字段名：`file`

返回 `FileItem`：

```json
{
  "id": "uuid",
  "filename": "report.pdf",
  "size_bytes": 1048576,
  "mime_type": "application/pdf",
  "url": "https://example.com/d/uuid/report.pdf",
  "created_at": "2026-05-23T08:00:00Z",
  "expires_at": "2026-05-30T08:00:00Z"
}
```

### `GET /api/files`

鉴权：Bearer Token

返回最近 200 个未过期文件：

```json
{
  "items": []
}
```

### `DELETE /api/files/{id}`

鉴权：Bearer Token

删除数据库记录和磁盘文件。

返回：

- `204` 删除成功
- `404` 文件不存在

### `GET /d/{id}/{filename}`

公开访问。

下载文件流。服务会校验：

- `id` 存在
- 文件未过期
- URL 中的 `filename` 与数据库原始文件名一致

## 鉴权

上传和管理接口通过 Bearer Token 鉴权：

```http
Authorization: Bearer <token>
```

Token 在配置文件中设置，可以配置多个。

比较使用常量时间比较，避免普通字符串比较带来的时序差异。

下载接口公开访问，不需要 Token。

## 清理任务

服务启动时会立即执行一次清理，然后每天按 UTC 时间执行一次。

默认：

```yaml
cleanup:
  retention_days: 7
  hour: 3
  minute: 0
```

行为：

1. 查询 `created_at` 早于保留期 cutoff 的文件。
2. 删除磁盘文件。
3. 删除数据库记录。
4. 单条失败会记录日志，不会阻断后续清理。
5. 磁盘文件已不存在视为已清理。

## 前端页面

### 登录页

- 显示项目名 `File Share`
- 输入 Token
- 支持明亮、暗色、跟随系统三种主题模式
- 默认跟随系统

### 首页

顶部：

- 项目标题
- 主题切换
- 退出登录

上传卡片：

- 拖拽或点击选择文件
- 上传进度
- 上传完成后显示结果面板

结果面板：

- 文件名
- 文件大小
- 过期时间
- 下载链接
- 复制按钮
- 二维码
- 上传下一个按钮

历史列表：

- 文件名
- 大小
- 上传时间
- 过期时间
- 操作按钮：复制、二维码、删除
- 单击行复制链接
- 双击行打开二维码
- 二维码弹窗支持 Esc 关闭

## 主题

前端使用 shadcn/ui 最新 OKLCH token 风格。

核心 token 包括：

- `background`
- `foreground`
- `card`
- `popover`
- `primary`
- `secondary`
- `muted`
- `accent`
- `destructive`
- `border`
- `input`
- `ring`

项目当前仍使用 Tailwind CSS 3，因此按钮 hover 中对带透明度的 CSS 变量使用显式 hover token，例如：

- `primary-hover`
- `secondary-hover`
- `destructive-hover`

二维码容器固定使用白底，保证扫码对比度。

## 构建

当前平台：

```bash
./scripts/build.sh
```

Linux amd64：

```bash
TARGETS=linux/amd64 ./scripts/build.sh
```

Linux arm64/aarch64：

```bash
TARGETS=linux/arm64 ./scripts/build.sh
```

多平台：

```bash
TARGETS=linux/amd64,linux/arm64 ./scripts/build.sh
```

输出目录：

```text
build/
├── file-share
├── linux-amd64/
│   └── file-share
└── linux-arm64/
    └── file-share
```

构建脚本会先构建前端，再构建 Go 二进制。

默认 Go 参数：

```bash
-ldflags="-s -w"
```

## 验证

后端测试：

```bash
go test ./...
```

前端构建：

```bash
cd web
npm run build
```

完整构建：

```bash
./scripts/build.sh
```
