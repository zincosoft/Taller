package models

import "time"

// Cliente representa una fila de la tabla `clientes`.
type Cliente struct {
	ID          uint64  `json:"id"`
	Nombre      string  `json:"nombre"`
	RazonSocial *string `json:"razon_social,omitempty"`
	RUC         *string `json:"ruc,omitempty"`
	Direccion   *string `json:"direccion,omitempty"`
	LocalidadID *uint64 `json:"localidad_id,omitempty"`
	RubroID     *uint64 `json:"rubro_id,omitempty"`
	Telefono    *string `json:"telefono,omitempty"`
	Email       *string `json:"email,omitempty"`
	Activo      bool    `json:"activo"`
	EsOcasional bool    `json:"es_ocasional"`
}

// Empleado representa una fila de `empleados`. El password_hash nunca
// se serializa a JSON (json:"-"), a diferencia del VB6 original que
// guardaba y comparaba el password en texto plano.
type Empleado struct {
	ID                   uint64  `json:"id"`
	Nombre               string  `json:"nombre"`
	Apellido             string  `json:"apellido"`
	CategoriaID          *uint64 `json:"categoria_id,omitempty"`
	CategoriaDescripcion *string `json:"categoria_descripcion,omitempty"`
	Cargo                *string `json:"cargo,omitempty"`
	Celular              *string `json:"celular,omitempty"`
	Email                *string `json:"email,omitempty"`
	Login                string  `json:"login"`
	PasswordHash         string  `json:"-"`
	Activo               bool    `json:"activo"`
}

// CategoriaEmpleado mapea los permisos que en VB6 se leian de
// CategoriasDeEmpleados y se guardaban en el objeto global `Permisos`.
type CategoriaEmpleado struct {
	ID                uint64 `json:"id"`
	Descripcion       string `json:"descripcion"`
	PermisoAltaOrden  bool   `json:"permiso_alta_orden"`
	PermisoAltaTarea  bool   `json:"permiso_alta_tarea"`
	PermisoModifOtros bool   `json:"permiso_modif_otros"`
	PermisoVerValores bool   `json:"permiso_ver_valores"`
	PermisoInformes   bool   `json:"permiso_informes"`
}

// OrdenTaller es el equivalente a una fila de `ordenes_taller`
// (antes `OrdenesControl`), el corazon del sistema.
type OrdenTaller struct {
	ID                      uint64     `json:"id"`
	TipoOrdenID             uint64     `json:"tipo_orden_id"`
	ClienteID               *uint64    `json:"cliente_id,omitempty"`
	ClienteOcasionalNombre  *string    `json:"cliente_ocasional_nombre,omitempty"`
	NumeroSerie             *string    `json:"numero_serie,omitempty"`
	ModeloID                *uint64    `json:"modelo_id,omitempty"`
	FechaIngreso            time.Time  `json:"fecha_ingreso"`
	FechaFinalizacion       *time.Time `json:"fecha_finalizacion,omitempty"`
	EmpleadoRecibioID       *uint64    `json:"empleado_recibio_id,omitempty"`
	UltimoEmpleadoTrabajoID *uint64    `json:"ultimo_empleado_trabajo_id,omitempty"`
	Precio1                 *float64   `json:"precio1,omitempty"`
	Precio2                 *float64   `json:"precio2,omitempty"`
	MonedaID                *uint64    `json:"moneda_id,omitempty"`
	EstadoID                uint64     `json:"estado_id"`
	SubestadoID             uint64     `json:"subestado_id"`
	PrioridadID             uint64     `json:"prioridad_id"`
	UbicacionID             uint64     `json:"ubicacion_id"`
	Accesorios              *string    `json:"accesorios,omitempty"`
	FallaReportada          *string    `json:"falla_reportada,omitempty"`
	EstadoEquipoObserv      *string    `json:"estado_equipo_observ,omitempty"`
	CreatedAt               time.Time  `json:"created_at"`
	UpdatedAt               time.Time  `json:"updated_at"`
}

// OrdenTallerInput es lo que llega en el body de POST/PUT. Se separa
// del modelo de lectura porque el cliente nunca deberia poder mandar
// id, created_at, etc.
type OrdenTallerInput struct {
	TipoOrdenID            uint64  `json:"tipo_orden_id"`
	ClienteID              *uint64 `json:"cliente_id,omitempty"`
	ClienteOcasionalNombre *string `json:"cliente_ocasional_nombre,omitempty"`
	NumeroSerie            *string `json:"numero_serie,omitempty"`
	ModeloID               *uint64 `json:"modelo_id,omitempty"`
	PrioridadID            uint64  `json:"prioridad_id"`
	Accesorios             *string `json:"accesorios,omitempty"`
	FallaReportada         *string `json:"falla_reportada,omitempty"`
	EstadoEquipoObserv     *string `json:"estado_equipo_observ,omitempty"`
}

// TareaRealizada es una fila de `tareas_realizadas`: cada accion que
// un tecnico registra sobre una orden.
type TareaRealizada struct {
	ID          uint64    `json:"id"`
	OrdenID     uint64    `json:"orden_id"`
	TecnicoID   *uint64   `json:"tecnico_id,omitempty"`
	SubestadoID uint64    `json:"subestado_id"`
	UbicacionID uint64    `json:"ubicacion_id"`
	Fecha       time.Time `json:"fecha"`
	Detalles    *string   `json:"detalles,omitempty"`
}

// TareaRealizadaInput es el body para registrar una nueva tarea.
// Replica la logica de `Guardar()` en frmOrdenesDeTaller.frm: al
// grabar una tarea tambien se actualiza el estado/subestado/ubicacion
// de la orden padre (eso lo hace el handler, no el modelo).
type TareaRealizadaInput struct {
	TecnicoID   *uint64 `json:"tecnico_id,omitempty"`
	SubestadoID uint64  `json:"subestado_id"`
	UbicacionID uint64  `json:"ubicacion_id"`
	Detalles    *string `json:"detalles,omitempty"`
}
