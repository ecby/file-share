package storage

import (
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
)

var ErrFileTooLarge = errors.New("file exceeds maximum upload size")

type SavedFile struct {
	StoragePath string
	SizeBytes   int64
	MimeType    string
}

func SaveUploadedFile(storageDir string, id string, originalFilename string, source io.Reader, maxBytes int64) (SavedFile, error) {
	if err := os.MkdirAll(storageDir, 0o755); err != nil {
		return SavedFile{}, err
	}

	storedName := id + filepath.Ext(originalFilename)
	relativePath := filepath.Base(storedName)
	finalPath := filepath.Join(storageDir, relativePath)
	tempPath := finalPath + ".uploading"

	target, err := os.OpenFile(tempPath, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o644)
	if err != nil {
		return SavedFile{}, err
	}

	limitedSource := io.LimitReader(source, maxBytes+1)
	sniffed := make([]byte, 512)
	sniffedBytes, readErr := limitedSource.Read(sniffed)
	if readErr != nil && readErr != io.EOF {
		target.Close()
		os.Remove(tempPath)
		return SavedFile{}, readErr
	}

	written, err := target.Write(sniffed[:sniffedBytes])
	if err != nil {
		target.Close()
		os.Remove(tempPath)
		return SavedFile{}, err
	}

	copiedBytes, err := io.Copy(target, limitedSource)
	closeErr := target.Close()
	if err != nil {
		os.Remove(tempPath)
		return SavedFile{}, err
	}
	if closeErr != nil {
		os.Remove(tempPath)
		return SavedFile{}, closeErr
	}

	sizeBytes := int64(written) + copiedBytes
	if sizeBytes > maxBytes {
		os.Remove(tempPath)
		return SavedFile{}, ErrFileTooLarge
	}

	if err := os.Rename(tempPath, finalPath); err != nil {
		os.Remove(tempPath)
		return SavedFile{}, err
	}

	mimeType := http.DetectContentType(sniffed[:sniffedBytes])
	if strings.TrimSpace(mimeType) == "" {
		mimeType = "application/octet-stream"
	}

	return SavedFile{
		StoragePath: relativePath,
		SizeBytes:   sizeBytes,
		MimeType:    mimeType,
	}, nil
}

func RemoveStoredFile(storageDir string, storagePath string) error {
	path := filepath.Join(storageDir, filepath.Base(storagePath))
	err := os.Remove(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	return err
}

func OpenStoredFile(storageDir string, storagePath string) (*os.File, error) {
	path := filepath.Join(storageDir, filepath.Base(storagePath))
	return os.Open(path)
}
