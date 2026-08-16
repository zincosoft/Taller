package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"github.com/go-chi/chi/v5"
)

type CatalogosHandler struct {
	DB *sql.DB
}

func NewCatalogosHandler(db *sql.DB) *CatalogosHandler {
	return &CatalogosHandler{DB: db}
}

// simpleIDNombre lista tablas de catalogo con forma (id, nombre) o
// (id, descripcion) -- cubre tipos_orden, ubicaciones, categorias_equipo,
// rubros, localidades. El nombre de tabla/columna nunca viene del
// request, siempre esta fijado en el codigo de cada Handle*, asi que
// no hay riesgo de inyeccion pese a concatenar el SELECT.
func (h *CatalogosHandler) simpleIDNombre(table, nombreCol string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		rows, err := h.DB.Query("SELECT id, " + nombreCol + " FROM " + table + " ORDER BY " + nombreCol)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		defer rows.Close()

		type item struct {
			ID     uint64 `json:"id"`
			Nombre string `json:"nombre"`
		}
		items := []item{}
		for rows.Next() {
			var it item
			if err := rows.Scan(&it.ID, &it.Nombre); err != nil {
				writeError(w, http.StatusInternalServerError, err)
				return
			}
			items = append(items, it)
		}
		writeJSON(w, http.StatusOK, items)
	}
}

func (h *CatalogosHandler) Routes(r chi.Router) {
	r.Get("/tipos-orden", h.simpleIDNombre("tipos_orden", "nombre"))
	r.Get("/ubicaciones", h.simpleIDNombre("ubicaciones", "nombre"))
	r.Get("/categorias-equipo", h.simpleIDNombre("categorias_equipo", "descripcion"))
	r.Get("/categorias-empleado", h.simpleIDNombre("categorias_empleado", "descripcion"))
	r.Get("/rubros", h.simpleIDNombre("rubros", "descripcion"))
	r.Get("/departamentos", h.ListDepartamentos)
	r.Get("/localidades", h.ListLocalidades)
	r.Get("/monedas", h.ListMonedas)
	r.Get("/prioridades", h.ListPrioridades)
	r.Get("/estados", h.ListEstados)
	r.Get("/subestados", h.ListSubestados)
	r.Get("/marcas", h.ListMarcas)
	r.Post("/marcas/resolver", h.ResolverMarca)
	r.Get("/modelos", h.ListModelos)
	r.Post("/modelos/resolver", h.ResolverModelo)
}

// ListDepartamentos devuelve los departamentos distintos que aparecen
// en localidades (no es una tabla propia, se aplano en el schema).
func (h *CatalogosHandler) ListDepartamentos(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query(`SELECT DISTINCT departamento FROM localidades
	                          WHERE departamento IS NOT NULL AND departamento <> ''
	                          ORDER BY departamento`)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []string{}
	for rows.Next() {
		var d string
		if err := rows.Scan(&d); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, d)
	}
	writeJSON(w, http.StatusOK, out)
}

// ListLocalidades soporta ?departamento= para el filtro en cascada
// Departamento -> Localidad de la pantalla de Reportes.
func (h *CatalogosHandler) ListLocalidades(w http.ResponseWriter, r *http.Request) {
	query := "SELECT id, nombre FROM localidades WHERE 1=1"
	args := []any{}
	if depto := r.URL.Query().Get("departamento"); depto != "" {
		query += " AND departamento = ?"
		args = append(args, depto)
	}
	query += " ORDER BY nombre"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	type item struct {
		ID     uint64 `json:"id"`
		Nombre string `json:"nombre"`
	}
	items := []item{}
	for rows.Next() {
		var it item
		if err := rows.Scan(&it.ID, &it.Nombre); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		items = append(items, it)
	}
	writeJSON(w, http.StatusOK, items)
}

type moneda struct {
	ID      uint64 `json:"id"`
	Nombre  string `json:"nombre"`
	Simbolo string `json:"simbolo"`
}

func (h *CatalogosHandler) ListMonedas(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query("SELECT id, nombre, simbolo FROM monedas ORDER BY id")
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []moneda{}
	for rows.Next() {
		var m moneda
		if err := rows.Scan(&m.ID, &m.Nombre, &m.Simbolo); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, m)
	}
	writeJSON(w, http.StatusOK, out)
}

type prioridad struct {
	ID     uint64 `json:"id"`
	Nombre string `json:"nombre"`
	Dias   int    `json:"dias"`
	Avisa  bool   `json:"avisa"`
}

// ListPrioridades se ordena por `dias`, no por `id` -- el id en Access
// no sigue el orden logico de las prioridades (ver nota del 12/08:
// P4 es id=1, P1 es id=2, etc.), asi que ordenar por id mostraria
// las prioridades salteadas en el select del formulario.
func (h *CatalogosHandler) ListPrioridades(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query("SELECT id, nombre, dias, avisa FROM prioridades ORDER BY dias")
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []prioridad{}
	for rows.Next() {
		var p prioridad
		if err := rows.Scan(&p.ID, &p.Nombre, &p.Dias, &p.Avisa); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, p)
	}
	writeJSON(w, http.StatusOK, out)
}

type estado struct {
	ID           uint64 `json:"id"`
	Nombre       string `json:"nombre"`
	EsFinalizado bool   `json:"es_finalizado"`
}

func (h *CatalogosHandler) ListEstados(w http.ResponseWriter, r *http.Request) {
	rows, err := h.DB.Query("SELECT id, nombre, es_finalizado FROM estados ORDER BY id")
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []estado{}
	for rows.Next() {
		var e estado
		if err := rows.Scan(&e.ID, &e.Nombre, &e.EsFinalizado); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, e)
	}
	writeJSON(w, http.StatusOK, out)
}

type subestado struct {
	ID          uint64 `json:"id"`
	EstadoID    uint64 `json:"estado_id"`
	TipoOrdenID uint64 `json:"tipo_orden_id"`
	Descripcion string `json:"descripcion"`
}

// ListSubestados soporta ?tipo_orden_id= y ?estado_id= para poblar el
// select en cascada del formulario de seguimiento (igual que
// VecSubEstados en VB6: dentro de cada tipo de orden, cada estado
// tiene su propio juego de sub-estados).
func (h *CatalogosHandler) ListSubestados(w http.ResponseWriter, r *http.Request) {
	query := "SELECT id, estado_id, tipo_orden_id, descripcion FROM subestados WHERE 1=1"
	args := []any{}
	if tipoOrdenID := r.URL.Query().Get("tipo_orden_id"); tipoOrdenID != "" {
		query += " AND tipo_orden_id = ?"
		args = append(args, tipoOrdenID)
	}
	if estadoID := r.URL.Query().Get("estado_id"); estadoID != "" {
		query += " AND estado_id = ?"
		args = append(args, estadoID)
	}
	query += " ORDER BY estado_id, descripcion"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []subestado{}
	for rows.Next() {
		var s subestado
		if err := rows.Scan(&s.ID, &s.EstadoID, &s.TipoOrdenID, &s.Descripcion); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, s)
	}
	writeJSON(w, http.StatusOK, out)
}

type marca struct {
	ID     uint64 `json:"id"`
	Nombre string `json:"nombre"`
}

// ListMarcas soporta ?categoria_equipo_id= para el filtro en cascada
// Tipo de equipo -> Marca: solo devuelve marcas que ya tienen algun
// modelo cargado en esa categoria.
func (h *CatalogosHandler) ListMarcas(w http.ResponseWriter, r *http.Request) {
	query := "SELECT id, nombre FROM marcas"
	args := []any{}
	if categoriaID := r.URL.Query().Get("categoria_equipo_id"); categoriaID != "" {
		query = `SELECT DISTINCT m.id, m.nombre FROM marcas m
		         JOIN modelos mo ON mo.marca_id = m.id
		         WHERE mo.categoria_equipo_id = ?`
		args = append(args, categoriaID)
	}
	query += " ORDER BY nombre"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []marca{}
	for rows.Next() {
		var m marca
		if err := rows.Scan(&m.ID, &m.Nombre); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, m)
	}
	writeJSON(w, http.StatusOK, out)
}

type resolverNombreInput struct {
	Nombre string `json:"nombre"`
}

// ResolverMarca replica el bloque de Guardar() en frmOrdenesDeTaller
// que buscaba la marca por nombre (case-insensitive) y la creaba si
// no existia. El frontend llama esto ANTES de crear la orden, para
// resolver el modelo_id definitivo (ver nota de diseno en ordenes.go).
func (h *CatalogosHandler) ResolverMarca(w http.ResponseWriter, r *http.Request) {
	var in resolverNombreInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil || in.Nombre == "" {
		writeError(w, http.StatusBadRequest, errBadRequest("nombre es obligatorio"))
		return
	}

	var id uint64
	err := h.DB.QueryRow("SELECT id FROM marcas WHERE nombre = ?", in.Nombre).Scan(&id)
	if err == sql.ErrNoRows {
		res, err := h.DB.Exec("INSERT INTO marcas (nombre) VALUES (?)", in.Nombre)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		newID, _ := res.LastInsertId()
		writeJSON(w, http.StatusCreated, map[string]int64{"id": newID})
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]uint64{"id": id})
}

type modeloItem struct {
	ID                uint64  `json:"id"`
	MarcaID           uint64  `json:"marca_id"`
	CategoriaEquipoID *uint64 `json:"categoria_equipo_id,omitempty"`
	Nombre            string  `json:"nombre"`
}

// ListModelos soporta ?marca_id= y ?categoria_equipo_id= para el filtro
// en cascada Tipo de equipo -> Marca -> Modelo.
func (h *CatalogosHandler) ListModelos(w http.ResponseWriter, r *http.Request) {
	query := "SELECT id, marca_id, categoria_equipo_id, nombre FROM modelos WHERE 1=1"
	args := []any{}
	if marcaID := r.URL.Query().Get("marca_id"); marcaID != "" {
		query += " AND marca_id = ?"
		args = append(args, marcaID)
	}
	if categoriaID := r.URL.Query().Get("categoria_equipo_id"); categoriaID != "" {
		query += " AND categoria_equipo_id = ?"
		args = append(args, categoriaID)
	}
	query += " ORDER BY nombre"

	rows, err := h.DB.Query(query, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()
	out := []modeloItem{}
	for rows.Next() {
		var m modeloItem
		if err := rows.Scan(&m.ID, &m.MarcaID, &m.CategoriaEquipoID, &m.Nombre); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		out = append(out, m)
	}
	writeJSON(w, http.StatusOK, out)
}

type resolverModeloInput struct {
	MarcaID           uint64  `json:"marca_id"`
	CategoriaEquipoID *uint64 `json:"categoria_equipo_id,omitempty"`
	Nombre            string  `json:"nombre"`
}

// ResolverModelo es el equivalente a ResolverMarca pero para modelos,
// unico dentro de marca+categoria de equipo (ver UNIQUE KEY
// idx_modelo_busqueda en el esquema). Se usa <=> en vez de = para
// categoria_equipo_id porque puede venir NULL (equipo sin tipo definido).
func (h *CatalogosHandler) ResolverModelo(w http.ResponseWriter, r *http.Request) {
	var in resolverModeloInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil || in.Nombre == "" || in.MarcaID == 0 {
		writeError(w, http.StatusBadRequest, errBadRequest("marca_id y nombre son obligatorios"))
		return
	}

	var id uint64
	err := h.DB.QueryRow(
		"SELECT id FROM modelos WHERE marca_id = ? AND categoria_equipo_id <=> ? AND nombre = ?",
		in.MarcaID, in.CategoriaEquipoID, in.Nombre,
	).Scan(&id)
	if err == sql.ErrNoRows {
		res, err := h.DB.Exec(
			"INSERT INTO modelos (marca_id, categoria_equipo_id, nombre) VALUES (?, ?, ?)",
			in.MarcaID, in.CategoriaEquipoID, in.Nombre,
		)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		newID, _ := res.LastInsertId()
		writeJSON(w, http.StatusCreated, map[string]int64{"id": newID})
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]uint64{"id": id})
}
