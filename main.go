package main

import (
	"log"
	"net/http"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"

	"taller-api/internal/config"
	"taller-api/internal/db"
	"taller-api/internal/handlers"
	appmw "taller-api/internal/middleware"
)

func main() {
	cfg := config.Load()

	conn, err := db.Connect(cfg.DSN())
	if err != nil {
		log.Fatalf("no se pudo conectar a la base: %v", err)
	}
	defer conn.Close()

	r := chi.NewRouter()
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   cfg.CORSOrigins,
		AllowedMethods:   []string{"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type", "Authorization"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	r.Route("/api", func(api chi.Router) {
		auth := handlers.NewAuthHandler(conn, cfg.JWTSecret)
		api.Post("/auth/login", auth.Login)

		api.Group(func(protected chi.Router) {
			protected.Use(appmw.RequireAuth(cfg.JWTSecret))

			ordenes := handlers.NewOrdenesHandler(conn)
			protected.Route("/ordenes", ordenes.Routes)

			clientes := handlers.NewClientesHandler(conn)
			protected.Route("/clientes", clientes.Routes)

			empleados := handlers.NewEmpleadosHandler(conn)
			protected.Route("/empleados", empleados.Routes)

			catalogos := handlers.NewCatalogosHandler(conn)
			protected.Route("/catalogos", catalogos.Routes)

			reportes := handlers.NewReportesHandler(conn)
			protected.Route("/reportes", reportes.Routes)
		})
	})

	log.Printf("escuchando en %s", cfg.ListenAddr)
	log.Fatal(http.ListenAndServe(cfg.ListenAddr, r))
}
