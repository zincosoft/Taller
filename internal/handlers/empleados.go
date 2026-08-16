package handlers

import (
	"database/sql"
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"

	"taller-api/internal/models"
)

type EmpleadosHandler struct {
	DB *sql.DB
}

func NewEmpleadosHandler(db *sql.DB) *EmpleadosHandler {
	return &EmpleadosHandler{DB: db}
}

func (h *EmpleadosHandler) Routes(r chi.Router) {
	r.Get("/", h.List)
	r.Post("/", h.Create)
	r.Get("/me/permisos", h.MisPermisos)
	r.Get("/{id}", h.Get)
	r.Put("/{id}", h.Update)
	r.Delete("/{id}", h.Delete)
	r.Post("/{id}/reactivar", h.Reactivar)
}

const empleadoSelectBase = `SELECT e.id, e.nombre, e.apellido, e.categoria_id, ce.descripcion,
                                    e.cargo, e.celular, e.email, e.login, e.activo
                             FROM empleados e
                             LEFT JOIN categorias_empleado ce ON ce.id = e.categoria_id`

func scanEmpleado(row interface{ Scan(...any) error }, e *models.Empleado) error {
	return row.Scan(&e.ID, &e.Nombre, &e.Apellido, &e.CategoriaID, &e.CategoriaDescripcion,
		&e.Cargo, &e.Celular, &e.Email, &e.Login, &e.Activo)
}

// List devuelve los tecnicos activos, usado para poblar los selects
// "Recibido por" / "Tecnico" de los formularios de orden y seguimiento.
// Con ?todos=1 (pantalla de administracion de empleados) tambien
// devuelve los inactivos.
func (h *EmpleadosHandler) List(w http.ResponseWriter, r *http.Request) {
	query := empleadoSelectBase + " WHERE 1=1"
	if r.URL.Query().Get("todos") != "1" {
		query += " AND e.activo = TRUE"
	}
	query += " ORDER BY e.nombre"

	rows, err := h.DB.Query(query)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	defer rows.Close()

	empleados := []models.Empleado{}
	for rows.Next() {
		var e models.Empleado
		if err := scanEmpleado(rows, &e); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		empleados = append(empleados, e)
	}
	writeJSON(w, http.StatusOK, empleados)
}

func (h *EmpleadosHandler) Get(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var e models.Empleado
	err := scanEmpleado(h.DB.QueryRow(empleadoSelectBase+" WHERE e.id = ?", id), &e)
	if err == sql.ErrNoRows {
		writeError(w, http.StatusNotFound, err)
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, e)
}

// MisPermisos devuelve los permisos del empleado logueado (via JWT),
// equivalente al objeto global `Permisos` que VB6 cargaba una vez al
// hacer login. El frontend lo consulta al arrancar la sesion para
// decidir que botones mostrar habilitados.
func (h *EmpleadosHandler) MisPermisos(w http.ResponseWriter, r *http.Request) {
	empleadoID := authEmployeeID(r)
	if empleadoID == nil {
		writeError(w, http.StatusUnauthorized, errBadRequest("no autenticado"))
		return
	}

	var p models.CategoriaEmpleado
	err := h.DB.QueryRow(`SELECT ce.id, ce.descripcion, ce.permiso_alta_orden,
	                              ce.permiso_alta_tarea, ce.permiso_modif_otros,
	                              ce.permiso_ver_valores, ce.permiso_informes
	                       FROM empleados e
	                       JOIN categorias_empleado ce ON ce.id = e.categoria_id
	                       WHERE e.id = ?`, *empleadoID).Scan(
		&p.ID, &p.Descripcion, &p.PermisoAltaOrden, &p.PermisoAltaTarea,
		&p.PermisoModifOtros, &p.PermisoVerValores, &p.PermisoInformes)
	if err == sql.ErrNoRows {
		writeError(w, http.StatusNotFound, errBadRequest("el empleado no tiene categoría asignada"))
		return
	}
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	writeJSON(w, http.StatusOK, p)
}

type empleadoInput struct {
	Nombre      string  `json:"nombre"`
	Apellido    string  `json:"apellido"`
	CategoriaID *uint64 `json:"categoria_id,omitempty"`
	Cargo       *string `json:"cargo,omitempty"`
	Celular     *string `json:"celular,omitempty"`
	Email       *string `json:"email,omitempty"`
	Login       string  `json:"login"`
	Password    string  `json:"password"`
	Activo      bool    `json:"activo"` // solo lo usa Update; Create siempre nace activo (default de la tabla)
}

func (h *EmpleadosHandler) Create(w http.ResponseWriter, r *http.Request) {
	var in empleadoInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if in.Nombre == "" || in.Login == "" || in.Password == "" {
		writeError(w, http.StatusBadRequest, errBadRequest("nombre, login y password son obligatorios"))
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	res, err := h.DB.Exec(`INSERT INTO empleados (nombre, apellido, categoria_id, cargo, celular, email, login, password_hash)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
		in.Nombre, in.Apellido, in.CategoriaID, in.Cargo, in.Celular, in.Email, in.Login, string(hash))
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	id, _ := res.LastInsertId()
	writeJSON(w, http.StatusCreated, map[string]int64{"id": id})
}

// Update edita los datos del empleado. Solo el propio empleado logueado
// puede editar su ficha (nadie edita el perfil de otro desde aca): las
// bajas/reactivaciones de otros empleados pasan por Delete/Reactivar,
// no por este endpoint. La contrasenia es opcional: si Password viene
// vacio se deja la que ya tenia (a diferencia de Create, donde es
// obligatoria). El campo activo viaja siempre en el body del formulario
// de edicion (uno mismo no deberia desactivarse, pero no hace falta
// bloquearlo aparte: ya no podria volver a loguearse para revertirlo).
func (h *EmpleadosHandler) Update(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	empleadoID := authEmployeeID(r)
	if empleadoID == nil || strconv.FormatUint(*empleadoID, 10) != id {
		writeError(w, http.StatusForbidden, errBadRequest("solo podes editar tu propia ficha de empleado"))
		return
	}

	var in empleadoInput
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		writeError(w, http.StatusBadRequest, err)
		return
	}
	if in.Nombre == "" || in.Login == "" {
		writeError(w, http.StatusBadRequest, errBadRequest("nombre y login son obligatorios"))
		return
	}

	if in.Password != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(in.Password), bcrypt.DefaultCost)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
		_, err = h.DB.Exec(`UPDATE empleados SET
			nombre=?, apellido=?, categoria_id=?, cargo=?, celular=?, email=?, login=?, activo=?, password_hash=?
			WHERE id=?`,
			in.Nombre, in.Apellido, in.CategoriaID, in.Cargo, in.Celular, in.Email, in.Login, in.Activo, string(hash), id)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
	} else {
		_, err := h.DB.Exec(`UPDATE empleados SET
			nombre=?, apellido=?, categoria_id=?, cargo=?, celular=?, email=?, login=?, activo=?
			WHERE id=?`,
			in.Nombre, in.Apellido, in.CategoriaID, in.Cargo, in.Celular, in.Email, in.Login, in.Activo, id)
		if err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

// Delete borra fisicamente al empleado si nunca quedo asociado a
// ninguna orden (como quien la recibio o como ultimo tecnico que
// trabajo en ella) ni a ninguna tarea/avance de taller -- en ese caso
// no hay ningun historial que se rompa. Si tiene alguna asociacion, se
// hace baja logica (activo=false) para no perder esa referencia: un
// empleado desactivado no puede loguearse (ver AuthHandler.Login) pero
// sigue apareciendo en el historial de ordenes/avances ya registrados.
func (h *EmpleadosHandler) Delete(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	var asociaciones int
	err := h.DB.QueryRow(`SELECT
		(SELECT COUNT(*) FROM ordenes_taller WHERE empleado_recibio_id = ? OR ultimo_empleado_trabajo_id = ?) +
		(SELECT COUNT(*) FROM tareas_realizadas WHERE tecnico_id = ?)`,
		id, id, id).Scan(&asociaciones)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}

	if asociaciones == 0 {
		if _, err := h.DB.Exec(`DELETE FROM empleados WHERE id = ?`, id); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
	} else {
		if _, err := h.DB.Exec(`UPDATE empleados SET activo = FALSE WHERE id = ?`, id); err != nil {
			writeError(w, http.StatusInternalServerError, err)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

// Reactivar revierte una baja logica. A diferencia de Update, no esta
// restringido al propio empleado: reactivar a otro es una accion
// administrativa (equivalente a la baja), no una edicion de perfil.
func (h *EmpleadosHandler) Reactivar(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")

	_, err := h.DB.Exec(`UPDATE empleados SET activo = TRUE WHERE id = ?`, id)
	if err != nil {
		writeError(w, http.StatusInternalServerError, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
