const API_BASE = window.TALLER_API_BASE || "http://localhost:8080/api";

const Auth = {
  getToken() { return localStorage.getItem("taller_token"); },
  getEmpleado() {
    const raw = localStorage.getItem("taller_empleado");
    return raw ? JSON.parse(raw) : null;
  },
  setSession(token, empleado) {
    localStorage.setItem("taller_token", token);
    localStorage.setItem("taller_empleado", JSON.stringify(empleado));
  },
  clearSession() {
    localStorage.removeItem("taller_token");
    localStorage.removeItem("taller_empleado");
  },
  isLoggedIn() { return !!this.getToken(); },
};

// Api centraliza las llamadas a taller-api. Si el backend devuelve 401
// (token vencido o invalido), limpia la sesion y manda al login -- asi
// ninguna pantalla tiene que manejar ese caso por separado.
const Api = {
  async request(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    const token = Auth.getToken();
    if (token) headers["Authorization"] = "Bearer " + token;

    const res = await fetch(API_BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    if (res.status === 401) {
      Auth.clearSession();
      location.hash = "#/login";
      throw new Error("Sesion vencida, iniciando sesion nuevamente");
    }

    if (!res.ok) {
      let msg = "Error " + res.status;
      try {
        const data = await res.json();
        if (data.error) msg = data.error;
      } catch (_) {}
      throw new Error(msg);
    }

    if (res.status === 204) return null;
    return res.json();
  },

  get(path) { return this.request("GET", path); },
  post(path, body) { return this.request("POST", path, body); },
  put(path, body) { return this.request("PUT", path, body); },
  del(path) { return this.request("DELETE", path); },

  login(login, password) { return this.post("/auth/login", { login, password }); },

  misPermisos() { return this.get("/empleados/me/permisos"); },
  empleados(filtros) {
    const params = new URLSearchParams(filtros || {});
    const qs = params.toString();
    return this.get("/empleados" + (qs ? "?" + qs : ""));
  },
  empleado(id) { return this.get("/empleados/" + id); },
  crearEmpleado(data) { return this.post("/empleados", data); },
  actualizarEmpleado(id, data) { return this.put("/empleados/" + id, data); },
  eliminarEmpleado(id) { return this.del("/empleados/" + id); },
  reactivarEmpleado(id) { return this.post("/empleados/" + id + "/reactivar"); },

  clientesBuscar(q) { return this.get("/clientes?q=" + encodeURIComponent(q)); },
  clientes(filtros) {
    const params = new URLSearchParams(filtros || {});
    const qs = params.toString();
    return this.get("/clientes" + (qs ? "?" + qs : ""));
  },
  cliente(id) { return this.get("/clientes/" + id); },
  crearCliente(data) { return this.post("/clientes", data); },
  actualizarCliente(id, data) { return this.put("/clientes/" + id, data); },
  eliminarCliente(id) { return this.del("/clientes/" + id); },

  ordenes(filtros) {
    const params = new URLSearchParams(filtros || {});
    const qs = params.toString();
    return this.get("/ordenes" + (qs ? "?" + qs : ""));
  },
  orden(id) { return this.get("/ordenes/" + id); },
  crearOrden(data) { return this.post("/ordenes", data); },
  actualizarOrden(id, data) { return this.put("/ordenes/" + id, data); },
  tareasDeOrden(id) { return this.get("/ordenes/" + id + "/tareas"); },
  crearTarea(ordenId, data) { return this.post("/ordenes/" + ordenId + "/tareas", data); },

  tiposOrden() { return this.get("/catalogos/tipos-orden"); },
  ubicaciones() { return this.get("/catalogos/ubicaciones"); },
  monedas() { return this.get("/catalogos/monedas"); },
  prioridades() { return this.get("/catalogos/prioridades"); },
  estados() { return this.get("/catalogos/estados"); },
  categoriasEquipo() { return this.get("/catalogos/categorias-equipo"); },
  categoriasEmpleado() { return this.get("/catalogos/categorias-empleado"); },
  departamentos() { return this.get("/catalogos/departamentos"); },
  localidades(departamento) {
    const qs = departamento ? "?departamento=" + encodeURIComponent(departamento) : "";
    return this.get("/catalogos/localidades" + qs);
  },
  rubros() { return this.get("/catalogos/rubros"); },
  subestados(tipoOrdenId, estadoId) {
    const params = new URLSearchParams();
    if (tipoOrdenId) params.set("tipo_orden_id", tipoOrdenId);
    if (estadoId) params.set("estado_id", estadoId);
    const qs = params.toString();
    return this.get("/catalogos/subestados" + (qs ? "?" + qs : ""));
  },
  marcas(categoriaEquipoId) {
    const qs = categoriaEquipoId ? "?categoria_equipo_id=" + categoriaEquipoId : "";
    return this.get("/catalogos/marcas" + qs);
  },
  resolverMarca(nombre) { return this.post("/catalogos/marcas/resolver", { nombre }); },
  modelos(marcaId, categoriaEquipoId) {
    const params = new URLSearchParams();
    if (marcaId) params.set("marca_id", marcaId);
    if (categoriaEquipoId) params.set("categoria_equipo_id", categoriaEquipoId);
    const qs = params.toString();
    return this.get("/catalogos/modelos" + (qs ? "?" + qs : ""));
  },
  resolverModelo(marcaId, nombre, categoriaEquipoId) {
    return this.post("/catalogos/modelos/resolver", { marca_id: marcaId, nombre, categoria_equipo_id: categoriaEquipoId || null });
  },

  reportesOrdenes(filtros) {
    const params = new URLSearchParams(filtros || {});
    const qs = params.toString();
    return this.get("/reportes/ordenes" + (qs ? "?" + qs : ""));
  },
  reportesTareas(filtros) {
    const params = new URLSearchParams(filtros || {});
    const qs = params.toString();
    return this.get("/reportes/tareas" + (qs ? "?" + qs : ""));
  },
};
