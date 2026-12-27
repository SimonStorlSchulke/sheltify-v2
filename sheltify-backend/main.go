package main

import (
	"log"
	"net/http"
	"os"
	"path/filepath"
	"sheltify-backend/handlers"
	"sheltify-backend/repository"
	"sheltify-backend/services"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"
)

func main() {
	if err := godotenv.Load(".env"); err != nil {
		log.Fatalln("Cannot load .env file:", err)
	}
	repository.Connect()

	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"https://*", "http://localhost:*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "PATCH"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))
	initRoutes(r)
	workDir, err := os.Getwd()
	if err != nil {
		log.Fatalln("Cannot determine the working directory:", err)
	}
	handlers.FileServer(r, "/api/static", http.Dir(filepath.Join(workDir, "static")))
	handlers.FileServer(r, "/api/uploads", http.Dir(filepath.Join(workDir, "uploads")))

	services.InitMailDialer()
	handlers.StartAutoBuild()

	port := os.Getenv("PORT")
	if port == "" {
		port = "3000"
	}
	// No read or write timeout: uploads and builds of the sites take minutes.
	server := &http.Server{
		Addr:              ":" + port,
		Handler:           r,
		ReadHeaderTimeout: 10 * time.Second,
		IdleTimeout:       2 * time.Minute,
	}
	log.Fatalln(server.ListenAndServe())
}
