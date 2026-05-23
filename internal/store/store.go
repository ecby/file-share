package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-sql-driver/mysql"
	_ "github.com/jackc/pgx/v5/stdlib"
	_ "modernc.org/sqlite"
)

type FileRecord struct {
	ID          string
	Filename    string
	SizeBytes   int64
	MimeType    string
	StoragePath string
	CreatedAt   time.Time
}

type Repository struct {
	db      *sql.DB
	dialect sqlDialect
}

type sqlDialect interface {
	EnsureSchema(ctx context.Context, db *sql.DB) error
	Placeholder(position int) string
}

type postgresDialect struct{}
type mysqlDialect struct{}
type sqliteDialect struct{}

func Open(ctx context.Context, databaseDriver string, databaseURL string) (*Repository, error) {
	driverName, dataSourceName, dialect, err := databaseConnection(databaseDriver, databaseURL)
	if err != nil {
		return nil, err
	}

	db, err := sql.Open(driverName, dataSourceName)
	if err != nil {
		return nil, err
	}
	if databaseDriver == "sqlite" {
		db.SetMaxOpenConns(1)
	}
	if err := db.PingContext(ctx); err != nil {
		db.Close()
		return nil, err
	}
	return &Repository{db: db, dialect: dialect}, nil
}

func (repository *Repository) Close() {
	repository.db.Close()
}

func (repository *Repository) EnsureSchema(ctx context.Context) error {
	return repository.dialect.EnsureSchema(ctx, repository.db)
}

func (repository *Repository) CreateFile(ctx context.Context, file FileRecord) error {
	query := fmt.Sprintf(`
INSERT INTO files (id, filename, size_bytes, mime_type, storage_path, created_at)
VALUES (%s, %s, %s, %s, %s, %s)
`,
		repository.dialect.Placeholder(1),
		repository.dialect.Placeholder(2),
		repository.dialect.Placeholder(3),
		repository.dialect.Placeholder(4),
		repository.dialect.Placeholder(5),
		repository.dialect.Placeholder(6),
	)
	_, err := repository.db.ExecContext(ctx, query, file.ID, file.Filename, file.SizeBytes, file.MimeType, file.StoragePath, file.CreatedAt.UTC())
	return err
}

func (repository *Repository) ListActiveFiles(ctx context.Context, retentionDays int) ([]FileRecord, error) {
	cutoff := time.Now().UTC().Add(-retentionDuration(retentionDays))
	query := fmt.Sprintf(`
SELECT id, filename, size_bytes, mime_type, storage_path, created_at
FROM files
WHERE created_at > %s
ORDER BY created_at DESC
LIMIT 200
`, repository.dialect.Placeholder(1))

	rows, err := repository.db.QueryContext(ctx, query, cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanFileRows(rows)
}

func (repository *Repository) FindFile(ctx context.Context, id string) (FileRecord, bool, error) {
	query := fmt.Sprintf(`
SELECT id, filename, size_bytes, mime_type, storage_path, created_at
FROM files
WHERE id = %s
`, repository.dialect.Placeholder(1))

	file, err := scanFileRow(repository.db.QueryRowContext(ctx, query, id))
	if errors.Is(err, sql.ErrNoRows) {
		return FileRecord{}, false, nil
	}
	if err != nil {
		return FileRecord{}, false, err
	}
	return file, true, nil
}

func (repository *Repository) DeleteFile(ctx context.Context, id string) (FileRecord, bool, error) {
	tx, err := repository.db.BeginTx(ctx, nil)
	if err != nil {
		return FileRecord{}, false, err
	}
	defer tx.Rollback()

	selectQuery := fmt.Sprintf(`
SELECT id, filename, size_bytes, mime_type, storage_path, created_at
FROM files
WHERE id = %s
`, repository.dialect.Placeholder(1))
	file, err := scanFileRow(tx.QueryRowContext(ctx, selectQuery, id))
	if errors.Is(err, sql.ErrNoRows) {
		return FileRecord{}, false, nil
	}
	if err != nil {
		return FileRecord{}, false, err
	}

	deleteQuery := fmt.Sprintf(`DELETE FROM files WHERE id = %s`, repository.dialect.Placeholder(1))
	if _, err := tx.ExecContext(ctx, deleteQuery, id); err != nil {
		return FileRecord{}, false, err
	}
	if err := tx.Commit(); err != nil {
		return FileRecord{}, false, err
	}
	return file, true, nil
}

func (repository *Repository) ExpiredFiles(ctx context.Context, retentionDays int) ([]FileRecord, error) {
	cutoff := time.Now().UTC().Add(-retentionDuration(retentionDays))
	query := fmt.Sprintf(`
SELECT id, filename, size_bytes, mime_type, storage_path, created_at
FROM files
WHERE created_at < %s
ORDER BY created_at ASC
`, repository.dialect.Placeholder(1))

	rows, err := repository.db.QueryContext(ctx, query, cutoff)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	return scanFileRows(rows)
}

func (repository *Repository) DeleteFileMetadata(ctx context.Context, id string) error {
	query := fmt.Sprintf(`DELETE FROM files WHERE id = %s`, repository.dialect.Placeholder(1))
	_, err := repository.db.ExecContext(ctx, query, id)
	return err
}

func databaseConnection(databaseDriver string, databaseURL string) (string, string, sqlDialect, error) {
	switch databaseDriver {
	case "postgres":
		return "pgx", databaseURL, postgresDialect{}, nil
	case "mysql":
		dataSourceName, err := mysqlDataSourceName(databaseURL)
		return "mysql", dataSourceName, mysqlDialect{}, err
	case "sqlite":
		dataSourceName, err := sqliteDataSourceName(databaseURL)
		return "sqlite", dataSourceName, sqliteDialect{}, err
	default:
		return "", "", nil, fmt.Errorf("unsupported database driver %q", databaseDriver)
	}
}

func mysqlDataSourceName(databaseURL string) (string, error) {
	if strings.HasPrefix(databaseURL, "mysql://") {
		return mysqlURLDataSourceName(databaseURL)
	}

	settings, err := mysql.ParseDSN(databaseURL)
	if err != nil {
		return "", err
	}
	settings.ParseTime = true
	settings.Loc = time.UTC
	return settings.FormatDSN(), nil
}

func mysqlURLDataSourceName(databaseURL string) (string, error) {
	parsedURL, err := url.Parse(databaseURL)
	if err != nil {
		return "", err
	}

	password, _ := parsedURL.User.Password()
	settings := mysql.NewConfig()
	settings.User = parsedURL.User.Username()
	settings.Passwd = password
	settings.Net = "tcp"
	settings.Addr = parsedURL.Host
	settings.DBName = strings.TrimPrefix(parsedURL.Path, "/")
	settings.ParseTime = true
	settings.Loc = time.UTC
	if settings.Params == nil {
		settings.Params = make(map[string]string)
	}
	for name, values := range parsedURL.Query() {
		for _, value := range values {
			settings.Params[name] = value
		}
	}
	return settings.FormatDSN(), nil
}

func sqliteDataSourceName(databaseURL string) (string, error) {
	if databaseURL == ":memory:" || strings.HasPrefix(databaseURL, "file:") {
		return databaseURL, nil
	}

	path := databaseURL
	if parsedURL, err := url.Parse(databaseURL); err == nil && parsedURL.Scheme == "sqlite" {
		path = parsedURL.Path
		if parsedURL.Host != "" {
			path = filepath.Join(string(filepath.Separator)+parsedURL.Host, parsedURL.Path)
		}
	}
	if path == "" {
		return "", errors.New("sqlite database_url must point to a file")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return "", err
	}
	return path, nil
}

func retentionDuration(retentionDays int) time.Duration {
	return time.Duration(retentionDays) * 24 * time.Hour
}

func scanFileRows(rows *sql.Rows) ([]FileRecord, error) {
	files := make([]FileRecord, 0)
	for rows.Next() {
		file, err := scanFileScanner(rows)
		if err != nil {
			return nil, err
		}
		files = append(files, file)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return files, nil
}

type fileScanner interface {
	Scan(dest ...any) error
}

func scanFileRow(row *sql.Row) (FileRecord, error) {
	return scanFileScanner(row)
}

func scanFileScanner(scanner fileScanner) (FileRecord, error) {
	var file FileRecord
	err := scanner.Scan(&file.ID, &file.Filename, &file.SizeBytes, &file.MimeType, &file.StoragePath, &file.CreatedAt)
	if err != nil {
		return FileRecord{}, err
	}
	file.CreatedAt = file.CreatedAt.UTC()
	return file, nil
}

func duplicateIndexError(err error) bool {
	var mysqlError *mysql.MySQLError
	if errors.As(err, &mysqlError) {
		return mysqlError.Number == 1061
	}
	return false
}

func executeSchema(ctx context.Context, db *sql.DB, queries ...string) error {
	for _, query := range queries {
		if _, err := db.ExecContext(ctx, query); err != nil {
			return err
		}
	}
	return nil
}

func (postgresDialect) EnsureSchema(ctx context.Context, db *sql.DB) error {
	return executeSchema(ctx, db,
		`
CREATE TABLE IF NOT EXISTS files (
    id           TEXT PRIMARY KEY,
    filename     TEXT NOT NULL,
    size_bytes   BIGINT NOT NULL,
    mime_type    TEXT NOT NULL DEFAULT 'application/octet-stream',
    storage_path TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
`,
		`
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files (created_at);
`,
	)
}

func (postgresDialect) Placeholder(position int) string {
	return fmt.Sprintf("$%d", position)
}

func (mysqlDialect) EnsureSchema(ctx context.Context, db *sql.DB) error {
	if err := executeSchema(ctx, db, `
CREATE TABLE IF NOT EXISTS files (
    id           VARCHAR(36) PRIMARY KEY,
    filename     TEXT NOT NULL,
    size_bytes   BIGINT NOT NULL,
    mime_type    VARCHAR(255) NOT NULL DEFAULT 'application/octet-stream',
    storage_path TEXT NOT NULL,
    created_at   DATETIME(6) NOT NULL
);
`); err != nil {
		return err
	}

	_, err := db.ExecContext(ctx, `CREATE INDEX idx_files_created_at ON files (created_at)`)
	if duplicateIndexError(err) {
		return nil
	}
	return err
}

func (mysqlDialect) Placeholder(int) string {
	return "?"
}

func (sqliteDialect) EnsureSchema(ctx context.Context, db *sql.DB) error {
	return executeSchema(ctx, db,
		`
CREATE TABLE IF NOT EXISTS files (
    id           TEXT PRIMARY KEY,
    filename     TEXT NOT NULL,
    size_bytes   INTEGER NOT NULL,
    mime_type    TEXT NOT NULL DEFAULT 'application/octet-stream',
    storage_path TEXT NOT NULL,
    created_at   TIMESTAMP NOT NULL
);
`,
		`
CREATE INDEX IF NOT EXISTS idx_files_created_at ON files (created_at);
`,
	)
}

func (sqliteDialect) Placeholder(int) string {
	return "?"
}
