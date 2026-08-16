package handlers

import (
	"encoding/json"
	"errors"
	"log"
	"net/http"

	"taller-api/internal/middleware"
)

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if data != nil {
		if err := json.NewEncoder(w).Encode(data); err != nil {
			log.Printf("error escribiendo respuesta JSON: %v", err)
		}
	}
}

func writeError(w http.ResponseWriter, status int, err error) {
	if status >= http.StatusInternalServerError {
		log.Printf("error interno: %v", err)
	}
	writeJSON(w, status, map[string]string{"error": err.Error()})
}

func errBadRequest(msg string) error {
	return errors.New(msg)
}

// authEmployeeID extrae el id de empleado logueado desde el contexto
// que dejo el middleware de auth (ver internal/middleware/auth.go).
// Placeholder por ahora: hay que conectarlo con el JWT real.
func authEmployeeID(r *http.Request) *uint64 {
	if id, ok := middleware.EmployeeIDFromContext(r); ok {
		return &id
	}
	return nil
}
