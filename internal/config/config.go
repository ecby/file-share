package config

import (
	"errors"
	"fmt"
	"os"

	"gopkg.in/yaml.v3"
)

type Settings struct {
	ListenAddr     string          `yaml:"listen_addr"`
	StorageDir     string          `yaml:"storage_dir"`
	DatabaseDriver string          `yaml:"database_driver"`
	DatabaseURL    string          `yaml:"database_url"`
	MaxUploadMB    int64           `yaml:"max_upload_mb"`
	Tokens         []string        `yaml:"tokens"`
	Cleanup        CleanupSchedule `yaml:"cleanup"`
	BaseURL        string          `yaml:"base_url"`
}

type CleanupSchedule struct {
	RetentionDays int `yaml:"retention_days"`
	Hour          int `yaml:"hour"`
	Minute        int `yaml:"minute"`
}

func Load(path string) (Settings, error) {
	content, err := os.ReadFile(path)
	if err != nil {
		return Settings{}, err
	}

	settings := defaultSettings()
	if err := yaml.Unmarshal(content, &settings); err != nil {
		return Settings{}, err
	}
	if err := settings.Validate(); err != nil {
		return Settings{}, err
	}
	return settings, nil
}

func defaultSettings() Settings {
	return Settings{
		ListenAddr:     ":8080",
		StorageDir:     "./data",
		DatabaseDriver: "sqlite",
		DatabaseURL:    "./data/file-share.sqlite3",
		MaxUploadMB:    100,
		Cleanup: CleanupSchedule{
			RetentionDays: 7,
			Hour:          3,
			Minute:        0,
		},
	}
}

func (settings Settings) Validate() error {
	if settings.ListenAddr == "" {
		return errors.New("listen_addr is required")
	}
	if settings.StorageDir == "" {
		return errors.New("storage_dir is required")
	}
	if !databaseDriverAllowed(settings.DatabaseDriver) {
		return errors.New("database_driver must be postgres, mysql, or sqlite")
	}
	if settings.DatabaseURL == "" {
		return errors.New("database_url is required")
	}
	if settings.MaxUploadMB <= 0 {
		return errors.New("max_upload_mb must be positive")
	}
	if len(settings.Tokens) == 0 {
		return errors.New("at least one token is required")
	}
	for index, token := range settings.Tokens {
		if token == "" {
			return fmt.Errorf("tokens[%d] must not be empty", index)
		}
	}
	if settings.Cleanup.RetentionDays <= 0 {
		return errors.New("cleanup.retention_days must be positive")
	}
	if settings.Cleanup.Hour < 0 || settings.Cleanup.Hour > 23 {
		return errors.New("cleanup.hour must be between 0 and 23")
	}
	if settings.Cleanup.Minute < 0 || settings.Cleanup.Minute > 59 {
		return errors.New("cleanup.minute must be between 0 and 59")
	}
	return nil
}

func databaseDriverAllowed(driver string) bool {
	switch driver {
	case "postgres", "mysql", "sqlite":
		return true
	default:
		return false
	}
}
