package main

import (
	"context"
	"embed"
	"flag"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"file-share/internal/cleaner"
	"file-share/internal/config"
	"file-share/internal/server"
	"file-share/internal/store"
)

//go:embed all:web/dist
var embeddedWebDist embed.FS

func main() {
	configPath := flag.String("c", "./config.yaml", "path to YAML configuration")
	flag.Parse()

	settings, err := config.Load(*configPath)
	if err != nil {
		log.Fatalf("load config: %v", err)
	}

	webDist, err := fs.Sub(embeddedWebDist, "web/dist")
	if err != nil {
		log.Fatalf("open embedded web assets: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	repository, err := store.Open(ctx, settings.DatabaseDriver, settings.DatabaseURL)
	if err != nil {
		log.Fatalf("connect database: %v", err)
	}
	defer repository.Close()

	if err := repository.EnsureSchema(ctx); err != nil {
		log.Fatalf("prepare database schema: %v", err)
	}

	cleanerProcess := cleaner.New(settings, repository)
	cleanerProcess.Start(ctx)

	httpServer := &http.Server{
		Addr:              settings.ListenAddr,
		Handler:           server.New(settings, repository, webDist),
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		log.Printf("file-share listening on %s", settings.ListenAddr)
		if err := httpServer.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("serve http: %v", err)
		}
	}()

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown http server: %v", err)
	}
}
