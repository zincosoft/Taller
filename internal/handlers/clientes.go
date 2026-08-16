package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"

	"taller-api/internal/models"
)

type ClientesHandler struct {
	DB *sql.DB
}

func NewClientesHandler(db *sql.DB) *ClientesHandler {
	return &ClientesHandler{DB: db}
}

func (h *ClientesHandler) Routes(r chi.Router) {
	r.Get("/", h.List)
	r.Post("/", h.Create)
	r.Get("/{id}", h.Get)
	r.Put("/{id}", h.Update)
	r.Delete("/{id}", h.Delete)
}

// List soporta ?q= para el autocompletado del formulario de alta de
// orden (busca por nombre o RUC, hasta 20 resultados, solo activos).
// Con ?todos=1 (usado por la pantalla de administracion de clientes)
// devuelve activos e inactivos, sin el limite de 20.
func (h *ClientesHandler) List(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	todos := r.URL.Query().Get("todos") == "1"

	query := `SELECT id, nombre, razon_social, ruc, direccion, localidad_id, rubro_id,
	                  telefono, email, activo, es_ocasional
	           FROM clientes WHERE 1=1`
	args := []any{}
	if !todos {
		query += " AND activo = TRUE"
	}
	if q != "" {
		query += " AND (nombre LIKE ? OR ruc LIKE ?)"
		like := "%" + q + "%"
		args = append(args, like, like)
	}
	query += " ORDER BY nombre LIMIT ?"
	limit := 20
	if todos {
		limit = 500
	}
	args = append(args, limit)

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	clientes := []models.Cliente{}
	for rows.Next() {
		var c models.Cliente
		if err := rows.Scan(&c.ID, &c.Nombre, &c.RazonSocial, &c.RUC, &c.Direccion,
			&c.LocalidadID, &c.RubroID, &c.Telefono, &c.Email, &c.Activo, &c.EsOcasional); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		clientes = append(clientes, c)
	}
	writeJSON(w, http.StatusOK, clientes)
}

func (h *ClientesHandler) Get(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var c models.Cliente
	err := h.DB.QueryRow(`SELECT id, nombre, razon_social, ruc, direccion, localidad_id, rubro_id,
	                              telefono, email, activo, es_ocasional
	                       FROM clientes WHERE id = ?`, id).Scan(
		&c.ID, &c.Nombre, &c.RazonSocial, &c.RUC, &c.Direccion,
		&c.LocalidadID, &c.RubroID, &c.Telefono, &c.Email, &c.Activo, &c.EsOcasional)
	if err == sql.ErrNoRows {
		writeError(w, http.StatusNotFound, err)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, c)
}

type clienteInput struct {
	Nombre      string  `json:"nombre"`
	RazonSocial *string `json:"razon_social,omitempty"`
	RUC         *string `json:"ruc,omitempty"`
	Direccion   *string `json:"direccion,omitempty"`
	LocalidadID *uint64 `json:"localidad_id,omitempty"`
	RubroID     *uint64 `json:"rubro_id,omitempty"`
	Telefono    *string `json:"telefono,omitempty"`
	Email       *string `json:"email,omitempty"`
	Activo      bool    `json:"activo"` // solo lo usa Update; Create siempre nace activo (default de la tabla)
}

// Create se usa tanto para el alta normal de cliente como, indirectamente,
// para el flujo de "cliente ocasional" del formulario de orden: si el
// frontend decide persistirlo como cliente real en vez de dejarlo como
// cliente_ocasional_nombre suelto en la orden, pasa por aca.
func (h *ClientesHandler) Create(w http.ResponseWriter, r *http.Request) {
	var in clienteInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if in.Nombre == "" {
		writeError(w, http.StatusBadRequest, errBadRequest("el nombre es obligatorio"))
		return
	}

	res, err := h.DB.Exec(`INSERT INTO clientes
		(nombre, razon_social, ruc, direccion, localidad_id, rubro_id, telefono, email)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		in.Nombre, in.RazonSocial, in.RUC, in.Direccion, in.LocalidadID, in.RubroID, in.Telefono, in.Email)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	id, _ := res.LastInsertId()
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

// Update permite tanto editar los datos del cliente como reactivarlo
// (el campo activo viaja en el mismo body, siempre presente en el
// formulario de edicion del frontend).
func (h *ClientesHandler) Update(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var in clienteInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if in.Nombre == "" {
		writeError(w, http.StatusBadRequest, errBadRequest("el nombre es obligatorio"))
		return
	}

	_, err := h.DB.Exec(`UPDATE clientes SET
		nombre=?, razon_social=?, ruc=?, direccion=?, localidad_id=?, rubro_id=?, telefono=?, email=?, activo=?
		WHERE id=?`,
		in.Nombre, in.RazonSocial, in.RUC, in.Direccion, in.LocalidadID, in.RubroID, in.Telefono, in.Email, in.Activo, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// Delete es una baja logica (activo=false), no un DELETE fisico: las
// ordenes historicas referencian clientes por FK y no tiene sentido
// perder el nombre de un cliente real solo porque dejo de operar.
func (h *ClientesHandler) Delete(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	_, err := h.DB.Exec(`UPDATE clientes SET activo = FALSE WHERE id = ?`, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
