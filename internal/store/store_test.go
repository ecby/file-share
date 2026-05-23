package store

import (
	"context"
	"testing"
	"time"
)

func TestSQLiteRepositoryLifecycle(t *testing.T) {
	ctx := context.Background()
	repository, err := Open(ctx, "sqlite", ":memory:")
	if err != nil {
		t.Fatalf("open sqlite repository: %v", err)
	}
	defer repository.Close()

	if err := repository.EnsureSchema(ctx); err != nil {
		t.Fatalf("ensure schema: %v", err)
	}

	activeFile := FileRecord{
		ID:          "active",
		Filename:    "active.txt",
		SizeBytes:   12,
		MimeType:    "text/plain",
		StoragePath: "active.txt",
		CreatedAt:   time.Now().UTC(),
	}
	expiredFile := FileRecord{
		ID:          "expired",
		Filename:    "expired.txt",
		SizeBytes:   8,
		MimeType:    "text/plain",
		StoragePath: "expired.txt",
		CreatedAt:   time.Now().UTC().Add(-8 * 24 * time.Hour),
	}

	for _, file := range []FileRecord{activeFile, expiredFile} {
		if err := repository.CreateFile(ctx, file); err != nil {
			t.Fatalf("create file %s: %v", file.ID, err)
		}
	}

	activeFiles, err := repository.ListActiveFiles(ctx, 7)
	if err != nil {
		t.Fatalf("list active files: %v", err)
	}
	if len(activeFiles) != 1 || activeFiles[0].ID != activeFile.ID {
		t.Fatalf("active files = %#v", activeFiles)
	}

	expiredFiles, err := repository.ExpiredFiles(ctx, 7)
	if err != nil {
		t.Fatalf("list expired files: %v", err)
	}
	if len(expiredFiles) != 1 || expiredFiles[0].ID != expiredFile.ID {
		t.Fatalf("expired files = %#v", expiredFiles)
	}

	deletedFile, found, err := repository.DeleteFile(ctx, activeFile.ID)
	if err != nil {
		t.Fatalf("delete file: %v", err)
	}
	if !found || deletedFile.ID != activeFile.ID {
		t.Fatalf("deleted file = %#v, found = %v", deletedFile, found)
	}

	_, found, err = repository.FindFile(ctx, activeFile.ID)
	if err != nil {
		t.Fatalf("find deleted file: %v", err)
	}
	if found {
		t.Fatal("deleted file is still present")
	}
}
