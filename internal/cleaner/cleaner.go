package cleaner

import (
	"context"
	"log"
	"time"

	"file-share/internal/config"
	"file-share/internal/storage"
	"file-share/internal/store"
)

type Runner struct {
	settings   config.Settings
	repository *store.Repository
}

func New(settings config.Settings, repository *store.Repository) Runner {
	return Runner{
		settings:   settings,
		repository: repository,
	}
}

func (runner Runner) Start(ctx context.Context) {
	go runner.run(ctx)
}

func (runner Runner) run(ctx context.Context) {
	runner.deleteExpiredFiles(ctx)

	timer := time.NewTimer(timeUntilNextCleanup(time.Now().UTC(), runner.settings.Cleanup.Hour, runner.settings.Cleanup.Minute))
	defer timer.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-timer.C:
			runner.deleteExpiredFiles(ctx)
			timer.Reset(24 * time.Hour)
		}
	}
}

func (runner Runner) deleteExpiredFiles(ctx context.Context) {
	files, err := runner.repository.ExpiredFiles(ctx, runner.settings.Cleanup.RetentionDays)
	if err != nil {
		log.Printf("clean expired files: list metadata: %v", err)
		return
	}

	for _, file := range files {
		if err := storage.RemoveStoredFile(runner.settings.StorageDir, file.StoragePath); err != nil {
			log.Printf("clean expired files: remove %s: %v", file.ID, err)
			continue
		}
		if err := runner.repository.DeleteFileMetadata(ctx, file.ID); err != nil {
			log.Printf("clean expired files: delete metadata %s: %v", file.ID, err)
		}
	}
}

func timeUntilNextCleanup(now time.Time, hour int, minute int) time.Duration {
	next := time.Date(now.Year(), now.Month(), now.Day(), hour, minute, 0, 0, time.UTC)
	if !next.After(now) {
		next = next.Add(24 * time.Hour)
	}
	return next.Sub(now)
}
