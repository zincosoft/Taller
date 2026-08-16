package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"

	"taller-api/internal/models"
)

type OrdenesHandler struct {
	DB *sql.DB
}

func NewOrdenesHandler(db *sql.DB) *OrdenesHandler {
	return &OrdenesHandler{DB: db}
}

// Routes registra las rutas de este recurso bajo /api/ordenes.
func (h *OrdenesHandler) Routes(r chi.Router) {
	r.Get("/", h.List)
	r.Post("/", h.Create)
	r.Get("/{id}", h.Get)
	r.Put("/{id}", h.Update)

	r.Get("/{id}/tareas", h.ListTareas)
	r.Post("/{id}/tareas", h.CreateTarea)
}

// ordenListItem es la forma "aplanada" de una orden para la grilla del
// listado: trae ya resueltos los nombres de las tablas relacionadas
// (cliente, marca/modelo, motivo, estado/subestado, tecnico asignado)
// para que el frontend no tenga que pedir cada catalogo aparte y cruzar
// ids a mano por cada fila.
type ordenListItem struct {
	ID                    uint64    `json:"id"`
	TipoOrdenNombre       string    `json:"tipo_orden_nombre"`
	ClienteNombre         string    `json:"cliente_nombre"`
	MarcaNombre           *string   `json:"marca_nombre,omitempty"`
	ModeloNombre          *string   `json:"modelo_nombre,omitempty"`
	CategoriaEquipoNombre *string   `json:"categoria_equipo_nombre,omitempty"`
	NumeroSerie           *string   `json:"numero_serie,omitempty"`
	FechaIngreso          time.Time `json:"fecha_ingreso"`
	FechaEstimada         time.Time `json:"fecha_estimada"`
	Precio2               *float64  `json:"precio2,omitempty"`
	MonedaSimbolo         *string   `json:"moneda_simbolo,omitempty"`
	EstadoNombre          string    `json:"estado_nombre"`
	SubestadoDescripcion  string    `json:"subestado_descripcion"`
	EmpleadoAsignado      *string   `json:"empleado_asignado,omitempty"`
}

// List soporta filtros por estado y cliente, equivalente a lo que
// hace frmFiltraOrd.frm en VB6 (filtros pendientes/terminados/todas).
func (h *OrdenesHandler) List(w http.ResponseWriter, r *http.Request) {
	q := `SELECT o.id, tor.nombre,
	             COALESCE(c.nombre, o.cliente_ocasional_nombre, 'Ocasional'),
	             m.nombre, mo.nombre, ce.descripcion, o.numero_serie, o.fecha_ingreso, p.dias,
	             o.precio2, mon.simbolo,
	             e.nombre, se.descripcion,
	             CONCAT(emp.nombre, ' ', emp.apellido)
	      FROM ordenes_taller o
		  JOIN prioridades p ON o.prioridad_id=p.id
	      JOIN tipos_orden tor ON tor.id = o.tipo_orden_id
	      JOIN estados e ON e.id = o.estado_id
	      JOIN subestados se ON se.id = o.subestado_id
	      LEFT JOIN clientes c ON c.id = o.cliente_id
	      LEFT JOIN modelos mo ON mo.id = o.modelo_id
	      LEFT JOIN marcas m ON m.id = mo.marca_id
	      LEFT JOIN categorias_equipo ce ON ce.id = mo.categoria_equipo_id
	      LEFT JOIN empleados emp ON emp.id = COALESCE(o.ultimo_empleado_trabajo_id, o.empleado_recibio_id)
	      LEFT JOIN monedas mon ON mon.id = o.moneda_id

	      WHERE 1=1`
	args := []any{}

	if estadoID := r.URL.Query().Get("estado_id"); estadoID != "" {
		q += " AND o.estado_id = ?"
		args = append(args, estadoID)
	}
	if clienteID := r.URL.Query().Get("cliente_id"); clienteID != "" {
		q += " AND o.cliente_id = ?"
		args = append(args, clienteID)
	}
	if asignadoID := r.URL.Query().Get("asignado_id"); asignadoID != "" {
		q += " AND COALESCE(o.ultimo_empleado_trabajo_id, o.empleado_recibio_id) = ?"
		args = append(args, asignadoID)
	}

	if filXPrioridad := r.URL.Query().Get("fil_x_prioridad"); filXPrioridad == "1" {
		q += " AND o.estado_id = 1 ORDER BY DATE_ADD(o.fecha_ingreso, INTERVAL p.dias DAY)"
	} else {
		q += " ORDER BY o.id DESC LIMIT 200"
	}

	rows, err := h.DB.Query(q, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	ordenes := []ordenListItem{}
	for rows.Next() {
		var o ordenListItem
		var dias int
		if err := rows.Scan(&o.ID, &o.TipoOrdenNombre, &o.ClienteNombre,
			&o.MarcaNombre, &o.ModeloNombre, &o.CategoriaEquipoNombre, &o.NumeroSerie, &o.FechaIngreso, &dias,
			&o.Precio2, &o.MonedaSimbolo,
			&o.EstadoNombre, &o.SubestadoDescripcion, &o.EmpleadoAsignado,
		); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		// La fecha estimada se calcula desde HOY, no desde fecha_ingreso
		// (igual que actualizarFechaEstimada() en nueva-orden.js): asi
		// una orden vieja que sigue pendiente muestra una fecha estimada
		// cercana, no una del pasado.
		o.FechaEstimada = time.Now().AddDate(0, 0, dias)
		ordenes = append(ordenes, o)
	}
	writeJSON(w, http.StatusOK, ordenes)
}

// ordenDetalle extiende a models.OrdenTaller (mismos campos, mismos
// nombres JSON) con los nombres ya resueltos de cliente/equipo/tecnico
// que necesita el reporte imprimible de la pantalla de seguimiento
// (ver /taller-web/js/seguimiento.js). Se mantiene separado de
// ordenListItem porque aca hace falta el detalle completo de un unico
// registro (direccion, telefono, etc.), no la vista aplanada de grilla.
type ordenDetalle struct {
	models.OrdenTaller
	ClienteNombre         *string `json:"cliente_nombre,omitempty"`
	ClienteDireccion      *string `json:"cliente_direccion,omitempty"`
	ClienteTelefono       *string `json:"cliente_telefono,omitempty"`
	CategoriaEquipoNombre *string `json:"categoria_equipo_nombre,omitempty"`
	MarcaNombre           *string `json:"marca_nombre,omitempty"`
	ModeloNombre          *string `json:"modelo_nombre,omitempty"`
	EmpleadoRecibioNombre *string `json:"empleado_recibio_nombre,omitempty"`
}

func (h *OrdenesHandler) Get(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var o ordenDetalle
	err := h.DB.QueryRow(`SELECT o.id, o.tipo_orden_id, o.cliente_id, o.cliente_ocasional_nombre,
	             o.numero_serie, o.modelo_id, o.fecha_ingreso, o.fecha_finalizacion,
	             o.empleado_recibio_id, o.ultimo_empleado_trabajo_id,
	             o.precio1, o.precio2, o.moneda_id, o.estado_id, o.subestado_id,
	             o.prioridad_id, o.ubicacion_id, o.accesorios, o.falla_reportada,
	             o.estado_equipo_observ, o.created_at, o.updated_at,
	             c.nombre, c.direccion, c.telefono,
	             ce.descripcion, m.nombre, mo.nombre,
	             CONCAT(emp.nombre, ' ', emp.apellido)
	      FROM ordenes_taller o
	      LEFT JOIN clientes c ON c.id = o.cliente_id
	      LEFT JOIN modelos mo ON mo.id = o.modelo_id
	      LEFT JOIN marcas m ON m.id = mo.marca_id
	      LEFT JOIN categorias_equipo ce ON ce.id = mo.categoria_equipo_id
	      LEFT JOIN empleados emp ON emp.id = o.empleado_recibio_id
	      WHERE o.id = ?`, id).Scan(
		&o.ID, &o.TipoOrdenID, &o.ClienteID, &o.ClienteOcasionalNombre,
		&o.NumeroSerie, &o.ModeloID, &o.FechaIngreso, &o.FechaFinalizacion,
		&o.EmpleadoRecibioID, &o.UltimoEmpleadoTrabajoID, &o.Precio1, &o.Precio2,
		&o.MonedaID, &o.EstadoID, &o.SubestadoID, &o.PrioridadID, &o.UbicacionID,
		&o.Accesorios, &o.FallaReportada, &o.EstadoEquipoObserv, &o.CreatedAt, &o.UpdatedAt,
		&o.ClienteNombre, &o.ClienteDireccion, &o.ClienteTelefono,
		&o.CategoriaEquipoNombre, &o.MarcaNombre, &o.ModeloNombre,
		&o.EmpleadoRecibioNombre,
	)
	if err == sql.ErrNoRows {
		writeError(w, http.StatusNotFound, err)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, o)
}

// Create replica el bloque `Case Agrego` de Guardar() en frmOrdenesDeTaller:
// arranca en estado 1 / primer subestado / ubicacion "Mostrador".
// A diferencia del VB6, la creacion de marca/modelo "al vuelo" se
// resuelve ANTES de llamar a este endpoint (el frontend primero
// resuelve o crea el modelo via /api/modelos, y aca solo se referencia
// el modelo_id ya existente). Esto separa responsabilidades y evita
// mezclar la creacion de catalogos con la creacion de la orden.
func (h *OrdenesHandler) Create(w http.ResponseWriter, r *http.Request) {
	var in models.OrdenTallerInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if in.ClienteID == nil && in.ClienteOcasionalNombre == nil {
		writeError(w, http.StatusBadRequest, errBadRequest("debe indicar cliente_id o cliente_ocasional_nombre"))
		return
	}

	empleadoID := authEmployeeID(r) // extraido del JWT, ver middleware/auth.go

	const primerEstadoID = 1
	const primerSubestadoID = 1 // TODO: resolver el primer subestado valido segun tipo_orden_id
	const ubicacionMostradorID = 1

	res, err := h.DB.Exec(`INSERT INTO ordenes_taller
		(tipo_orden_id, cliente_id, cliente_ocasional_nombre, numero_serie, modelo_id,
		 fecha_ingreso, empleado_recibio_id, estado_id, subestado_id, prioridad_id,
		 ubicacion_id, accesorios, falla_reportada, estado_equipo_observ)
		VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?)`,
		in.TipoOrdenID, in.ClienteID, in.ClienteOcasionalNombre, in.NumeroSerie, in.ModeloID,
		empleadoID, primerEstadoID, primerSubestadoID, in.PrioridadID,
		ubicacionMostradorID, in.Accesorios, in.FallaReportada, in.EstadoEquipoObserv)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	id, _ := res.LastInsertId()
	w.Header().Set("Location", "/api/ordenes/"+strconv.FormatInt(id, 10))
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

func (h *OrdenesHandler) Update(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var in models.OrdenTallerInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	_, err := h.DB.Exec(`UPDATE ordenes_taller SET
		tipo_orden_id=?, cliente_id=?, cliente_ocasional_nombre=?, numero_serie=?,
		modelo_id=?, prioridad_id=?, accesorios=?, falla_reportada=?, estado_equipo_observ=?
		WHERE id=?`,
		in.TipoOrdenID, in.ClienteID, in.ClienteOcasionalNombre, in.NumeroSerie,
		in.ModeloID, in.PrioridadID, in.Accesorios, in.FallaReportada, in.EstadoEquipoObserv, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (h *OrdenesHandler) ListTareas(w http.ResponseWriter, r *http.Request) {
	ordenID := chi.URLParam(r, "id")

	rows, err := h.DB.Query(`SELECT id, orden_id, tecnico_id, subestado_id, ubicacion_id, fecha, detalles
	      FROM tareas_realizadas WHERE orden_id = ? ORDER BY fecha DESC`, ordenID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	tareas := []models.TareaRealizada{}
	for rows.Next() {
		var t models.TareaRealizada
		if err := rows.Scan(&t.ID, &t.OrdenID, &t.TecnicoID, &t.SubestadoID, &t.UbicacionID, &t.Fecha, &t.Detalles); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		tareas = append(tareas, t)
	}
	writeJSON(w, http.StatusOK, tareas)
}

// CreateTarea replica el bloque `Case AgregoTarea` de Guardar(): inserta
// la tarea Y actualiza estado/subestado/ubicacion/ultimo_empleado de la
// orden padre en una sola transaccion (en VB6 esto eran 2-3 sentencias
// sueltas sin transaccion real, con riesgo de quedar a mitad de camino
// si fallaba la segunda).
func (h *OrdenesHandler) CreateTarea(w http.ResponseWriter, r *http.Request) {
	ordenID := chi.URLParam(r, "id")

	var in models.TareaRealizadaInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}

	tx, err := h.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer tx.Rollback()

	res, err := tx.Exec(`INSERT INTO tareas_realizadas
		(orden_id, tecnico_id, subestado_id, ubicacion_id, fecha, detalles)
		VALUES (?, ?, ?, ?, NOW(), ?)`,
		ordenID, in.TecnicoID, in.SubestadoID, in.UbicacionID, in.Detalles)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	// Se resuelve el estado_id a partir del subestado (relacion 1:N en
	// el esquema), y si ese estado es terminal se completa fecha_finalizacion
	// -- reemplaza el "if idEstado = 2" hardcodeado del original.
	_, err = tx.Exec(`UPDATE ordenes_taller o
		JOIN subestados se ON se.id = ?
		JOIN estados e ON e.id = se.estado_id
		SET o.subestado_id = se.id,
		    o.estado_id = e.id,
		    o.ubicacion_id = ?,
		    o.ultimo_empleado_trabajo_id = ?,
		    o.fecha_finalizacion = IF(e.es_finalizado AND o.fecha_finalizacion IS NULL, CURDATE(), o.fecha_finalizacion)
		WHERE o.id = ?`,
		in.SubestadoID, in.UbicacionID, in.TecnicoID, ordenID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	id, _ := res.LastInsertId()
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}
