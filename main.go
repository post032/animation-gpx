package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"runtime"
	"sync/atomic"
	"time"
)

// dist is produced by `npm run build` before the Go executable is compiled.
//
//go:embed all:dist
var assets embed.FS

var version = "dev"

func openBrowser(url string) error {
	var command *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		command = exec.Command("rundll32", "url.dll,FileProtocolHandler", url)
	case "darwin":
		command = exec.Command("open", url)
	default:
		command = exec.Command("xdg-open", url)
	}
	return command.Start()
}

func main() {
	web, err := fs.Sub(assets, "dist")
	if err != nil {
		log.Fatal(err)
	}

	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		log.Fatal(err)
	}

	var lastHeartbeat atomic.Int64
	lastHeartbeat.Store(time.Now().UnixNano())
	files := http.FileServer(http.FS(web))
	mux := http.NewServeMux()
	mux.HandleFunc("/__heartbeat", func(response http.ResponseWriter, _ *http.Request) {
		lastHeartbeat.Store(time.Now().UnixNano())
		response.Header().Set("Cache-Control", "no-store")
		response.WriteHeader(http.StatusNoContent)
	})
	mux.HandleFunc("/__version", func(response http.ResponseWriter, _ *http.Request) {
		response.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = fmt.Fprint(response, version)
	})
	mux.Handle("/", http.HandlerFunc(func(response http.ResponseWriter, request *http.Request) {
		response.Header().Set("X-Content-Type-Options", "nosniff")
		// Public tile providers, including OpenStreetMap, require a valid
		// Referer header to enforce their usage policy. Send only the local
		// application's origin, never the full path or user data.
		response.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		files.ServeHTTP(response, request)
	}))

	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second}
	done := make(chan struct{})
	go func() {
		defer close(done)
		if serveErr := server.Serve(listener); serveErr != nil && serveErr != http.ErrServerClosed {
			log.Printf("server: %v", serveErr)
		}
	}()

	url := "http://" + listener.Addr().String()
	if err := openBrowser(url); err != nil {
		log.Printf("Откройте в браузере: %s", url)
	}

	// The browser tab sends a heartbeat. Once it is closed, the background
	// process exits automatically instead of remaining in memory indefinitely.
	ticker := time.NewTicker(5 * time.Second)
	defer ticker.Stop()
	for range ticker.C {
		last := time.Unix(0, lastHeartbeat.Load())
		if time.Since(last) > 25*time.Second {
			_ = server.Close()
			<-done
			os.Exit(0)
		}
	}
}
