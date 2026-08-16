package handlers

import (
	"database/sql"
	"net/http"
	"time"

	"github.com/go-chi/chi/v5"
)

type ReportesHandler struct {
	DB *sql.DB
}

func NewReportesHandler(db *sql.DB) *ReportesHandler {
	return &ReportesHandler{DB: db}
}

func (h *ReportesHandler) Routes(r chi.Router) {
	r.Get("/ordenes", h.Ordenes)
	r.Get("/tareas", h.Tareas)
}

// reporteFiltros agrupa los filtros combinables de la pantalla de
// Reportes (equivalente a frmReportes.frm en VB6): todos son
// opcionales y se combinan con AND. Se separa del resto de handlers
// porque son muchos mas filtros que en el listado normal de ordenes.
type reporteFiltros struct {
	where string
	args  []any
}

func construirFiltros(r *http.Request) reporteFiltros {
	q := r.URL.Query()
	f := reporteFiltros{where: " WHERE 1=1", args: []any{}}

	add := func(cond string, val string) {
		if val == "" {
			return
		}
		f.where += " AND " + cond
		f.args = append(f.args, val)
	}

	add("o.id = ?", q.Get("numero_orden"))
	add("o.tipo_orden_id = ?", q.Get("tipo_orden_id"))
	add("o.cliente_id = ?", q.Get("cliente_id"))
	add("loc.departamento = ?", q.Get("departamento"))
	add("c.localidad_id = ?", q.Get("localidad_id"))
	add("o.estado_id = ?", q.Get("estado_id"))
	add("o.subestado_id = ?", q.Get("subestado_id"))
	add("ce.id = ?", q.Get("categoria_equipo_id"))
	add("m.id = ?", q.Get("marca_id"))
	add("mo.id = ?", q.Get("modelo_id"))
	add("COALESCE(o.ultimo_empleado_trabajo_id, o.empleado_recibio_id) = ?", q.Get("asignado_id"))
	add("o.ubicacion_id = ?", q.Get("ubicacion_id"))
	add("o.moneda_id = ?", q.Get("moneda_id"))
	add("EXISTS (SELECT 1 FROM tareas_realizadas t WHERE t.orden_id = o.id AND t.tecnico_id = ?)", q.Get("tecnico_id"))
	add("o.fecha_ingreso >= ?", q.Get("fecha_ingreso_desde"))
	add("o.fecha_ingreso < DATE_ADD(?, INTERVAL 1 DAY)", q.Get("fecha_ingreso_hasta"))
	add("o.fecha_finalizacion >= ?", q.Get("fecha_fin_desde"))
	add("o.fecha_finalizacion < DATE_ADD(?, INTERVAL 1 DAY)", q.Get("fecha_fin_hasta"))

	return f
}

const reportesJoinBase = `
	FROM ordenes_taller o
	JOIN tipos_orden tor ON tor.id = o.tipo_orden_id
	JOIN estados e ON e.id = o.estado_id
	JOIN subestados se ON se.id = o.subestado_id
	JOIN prioridades p ON p.id = o.prioridad_id
	LEFT JOIN clientes c ON c.id = o.cliente_id
	LEFT JOIN localidades loc ON loc.id = c.localidad_id
	LEFT JOIN modelos mo ON mo.id = o.modelo_id
	LEFT JOIN marcas m ON m.id = mo.marca_id
	LEFT JOIN categorias_equipo ce ON ce.id = mo.categoria_equipo_id
	LEFT JOIN empleados emp ON emp.id = COALESCE(o.ultimo_empleado_trabajo_id, o.empleado_recibio_id)
	LEFT JOIN empleados empr ON empr.id = o.empleado_recibio_id
	LEFT JOIN ubicaciones u ON u.id = o.ubicacion_id
	LEFT JOIN monedas mon ON mon.id = o.moneda_id`

type reporteOrdenItem struct {
	ID                    uint64         `json:"id"`
	TipoOrdenNombre       string         `json:"tipo_orden_nombre"`
	ClienteNombre         string         `json:"cliente_nombre"`
	ClienteDireccion      *string        `json:"cliente_direccion,omitempty"`
	ClienteTelefono       *string        `json:"cliente_telefono,omitempty"`
	MarcaNombre           *string        `json:"marca_nombre,omitempty"`
	ModeloNombre          *string        `json:"modelo_nombre,omitempty"`
	CategoriaEquipoNombre *string        `json:"categoria_equipo_nombre,omitempty"`
	NumeroSerie           *string        `json:"numero_serie,omitempty"`
	FechaIngreso          time.Time      `json:"fecha_ingreso"`
	FechaFinalizacion     *time.Time     `json:"fecha_finalizacion,omitempty"`
	FechaEstimada         time.Time      `json:"fecha_estimada"`
	Precio1               *float64       `json:"precio1,omitempty"`
	Precio2               *float64       `json:"precio2,omitempty"`
	MonedaSimbolo         *string        `json:"moneda_simbolo,omitempty"`
	EstadoNombre          string         `json:"estado_nombre"`
	SubestadoDescripcion  string         `json:"subestado_descripcion"`
	UbicacionNombre       *string        `json:"ubicacion_nombre,omitempty"`
	EmpleadoAsignado      *string        `json:"empleado_asignado,omitempty"`
	EmpleadoRecibioNombre *string        `json:"empleado_recibio_nombre,omitempty"`
	FallaReportada        *string        `json:"falla_reportada,omitempty"`
	Tareas                []tareaAnidada `json:"tareas,omitempty"`
}

// tareaAnidada es la forma resumida de una tarea cuando viaja adentro
// de una orden (reporte "Listado de Ordenes con Tareas"), sin repetir
// los datos de la orden que ya estan en el nivel de arriba.
type tareaAnidada struct {
	Fecha     time.Time `json:"fecha"`
	Tecnico   *string   `json:"tecnico"`
	Subestado string    `json:"subestado"`
	Detalles  *string   `json:"detalles,omitempty"`
}

// ordenarPor traduce el select "Orden" de la pantalla de reportes a un
// ORDER BY seguro (nunca viene texto libre del cliente hacia el SQL).
func ordenarPor(valor string) string {
	switch valor {
	case "fecha":
		return " ORDER BY o.fecha_ingreso"
	case "cliente":
		return " ORDER BY cliente_nombre"
	case "prioridad":
		// Igual que el "Filtro x Prioridad" del listado: mas urgente primero.
		return " ORDER BY DATE_ADD(o.fecha_ingreso, INTERVAL p.dias DAY)"
	default:
		return " ORDER BY o.id"
	}
}

// Ordenes cubre los reportes "Listado de Ordenes" y "Pendientes x
// Prioridad" (que es el mismo listado con orden_por=prioridad).
func (h *ReportesHandler) Ordenes(w http.ResponseWriter, r *http.Request) {
	f := construirFiltros(r)

	q := `SELECT o.id, tor.nombre,
	             COALESCE(c.nombre, o.cliente_ocasional_nombre, 'Ocasional') AS cliente_nombre,
	             c.direccion, c.telefono,
	             m.nombre, mo.nombre, ce.descripcion, o.numero_serie, o.fecha_ingreso, o.fecha_finalizacion, p.dias,
	             o.precio1, o.precio2, mon.simbolo,
	             e.nombre, se.descripcion, u.nombre,
	             CONCAT(emp.nombre, ' ', emp.apellido),
	             CONCAT(empr.nombre, ' ', empr.apellido), o.falla_reportada` + reportesJoinBase + f.where + ordenarPor(r.URL.Query().Get("orden_por")) + " LIMIT 1000"

	rows, err := h.DB.Query(q, f.args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	ordenes := []reporteOrdenItem{}
	for rows.Next() {
		var o reporteOrdenItem
		var dias int
		if err := rows.Scan(&o.ID, &o.TipoOrdenNombre, &o.ClienteNombre,
			&o.ClienteDireccion, &o.ClienteTelefono,
			&o.MarcaNombre, &o.ModeloNombre, &o.CategoriaEquipoNombre, &o.NumeroSerie,
			&o.FechaIngreso, &o.FechaFinalizacion, &dias,
			&o.Precio1, &o.Precio2, &o.MonedaSimbolo,
			&o.EstadoNombre, &o.SubestadoDescripcion, &o.UbicacionNombre,
			&o.EmpleadoAsignado, &o.EmpleadoRecibioNombre, &o.FallaReportada,
		); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		o.FechaEstimada = time.Now().AddDate(0, 0, dias)
		ordenes = append(ordenes, o)
	}

	// "Listado de Ordenes con Tareas": una segunda consulta trae todos
	// los avances de las ordenes ya filtradas y los agrupa por orden_id,
	// en vez de repetir el JOIN completo de filtros contra tareas_realizadas.
	if r.URL.Query().Get("con_tareas") == "1" && len(ordenes) > 0 {
		ids := make([]any, len(ordenes))
		placeholders := ""
		porOrden := map[uint64][]tareaAnidada{}
		for i, o := range ordenes {
			ids[i] = o.ID
			if i > 0 {
				placeholders += ","
			}
			placeholders += "?"
			porOrden[o.ID] = []tareaAnidada{}
		}

		tRows, err := h.DB.Query(`SELECT t.orden_id, t.fecha, CONCAT(tec.nombre, ' ', tec.apellido), tse.descripcion, t.detalles
			FROM tareas_realizadas t
			LEFT JOIN empleados tec ON tec.id = t.tecnico_id
			LEFT JOIN subestados tse ON tse.id = t.subestado_id
			WHERE t.orden_id IN (`+placeholders+`)
			ORDER BY t.fecha`, ids...)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		defer tRows.Close()
		for tRows.Next() {
			var ordenID uint64
			var ta tareaAnidada
			if err := tRows.Scan(&ordenID, &ta.Fecha, &ta.Tecnico, &ta.Subestado, &ta.Detalles); err != nil {
				writeError(w, http.StatusInternalServerError, err)
				return
			}
			porOrden[ordenID] = append(porOrden[ordenID], ta)
		}
		for i := range ordenes {
			ordenes[i].Tareas = porOrden[ordenes[i].ID]
		}
	}

	writeJSON(w, http.StatusOK, ordenes)
}

type reporteTareaItem struct {
	ID            uint64    `json:"id"`
	OrdenID       uint64    `json:"orden_id"`
	Fecha         time.Time `json:"fecha"`
	Tecnico       *string   `json:"tecnico"`
	Subestado     string    `json:"subestado"`
	Ubicacion     *string   `json:"ubicacion"`
	Detalles      *string   `json:"detalles,omitempty"`
	ClienteNombre string    `json:"cliente_nombre"`
	MarcaNombre   *string   `json:"marca_nombre,omitempty"`
	ModeloNombre  *string   `json:"modelo_nombre,omitempty"`
}

// Tareas cubre "Listado de Tareas": una fila por avance, no por orden,
// pero filtrado con los mismos criterios (a nivel de la orden a la que
// pertenece cada tarea).
func (h *ReportesHandler) Tareas(w http.ResponseWriter, r *http.Request) {
	f := construirFiltros(r)

	q := `SELECT t.id, t.orden_id, t.fecha,
	             CONCAT(tec.nombre, ' ', tec.apellido), tse.descripcion, tu.nombre, t.detalles,
	             COALESCE(c.nombre, o.cliente_ocasional_nombre, 'Ocasional'),
	             m.nombre, mo.nombre
	      FROM tareas_realizadas t
	      JOIN ordenes_taller o ON o.id = t.orden_id
	      LEFT JOIN empleados tec ON tec.id = t.tecnico_id
	      LEFT JOIN subestados tse ON tse.id = t.subestado_id
	      LEFT JOIN ubicaciones tu ON tu.id = t.ubicacion_id
	      JOIN tipos_orden tor ON tor.id = o.tipo_orden_id
	      JOIN estados e ON e.id = o.estado_id
	      JOIN subestados se ON se.id = o.subestado_id
	      JOIN prioridades p ON p.id = o.prioridad_id
	      LEFT JOIN clientes c ON c.id = o.cliente_id
	      LEFT JOIN localidades loc ON loc.id = c.localidad_id
	      LEFT JOIN modelos mo ON mo.id = o.modelo_id
	      LEFT JOIN marcas m ON m.id = mo.marca_id
	      LEFT JOIN categorias_equipo ce ON ce.id = mo.categoria_equipo_id
	      LEFT JOIN empleados emp ON emp.id = COALESCE(o.ultimo_empleado_trabajo_id, o.empleado_recibio_id)
	      LEFT JOIN ubicaciones u ON u.id = o.ubicacion_id
	      LEFT JOIN monedas mon ON mon.id = o.moneda_id` +
		f.where + " ORDER BY t.fecha DESC LIMIT 2000"

	rows, err := h.DB.Query(q, f.args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	tareas := []reporteTareaItem{}
	for rows.Next() {
		var t reporteTareaItem
		if err := rows.Scan(&t.ID, &t.OrdenID, &t.Fecha,
			&t.Tecnico, &t.Subestado, &t.Ubicacion, &t.Detalles,
			&t.ClienteNombre, &t.MarcaNombre, &t.ModeloNombre,
		); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		tareas = append(tareas, t)
	}
	writeJSON(w, http.StatusOK, tareas)
}
