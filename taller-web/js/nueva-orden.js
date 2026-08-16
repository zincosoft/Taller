async function renderNuevaOrden() {
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  const card = el("div", { class: "card" }, [
    el("p", { class: "card-title" }, ["Nueva orden"]),
    el("p", { class: "card-subtitle" }, ["El numero de orden se asigna automaticamente al guardar."]),
    el("div", { class: "empty-state" }, ["Cargando..."]),
  ]);
  page.appendChild(card);

  let tiposOrden, prioridades, empleados, marcas, categoriasEquipo;
  try {
    [tiposOrden, prioridades, empleados, marcas, categoriasEquipo] = await Promise.all([
      Api.tiposOrden(), Api.prioridades(), Api.empleados(), Api.marcas(), Api.categoriasEquipo(),
    ]);
  } catch (err) {
    card.innerHTML = "";
    showError(card, err.message);
    return;
  }

  const empleadoActual = Auth.getEmpleado();
  let clienteSeleccionado = null; // { id, nombre } o null si es ocasional
  let marcaSeleccionadaId = null;

  card.innerHTML = "";
  card.appendChild(el("p", { class: "card-title" }, ["Nueva orden"]));
  card.appendChild(el("p", { class: "card-subtitle" }, ["El numero de orden se asigna automaticamente al guardar."]));

  // --- Fila 1: motivo, prioridad, fecha estimada ---
  const selMotivo = selectFrom(tiposOrden, "nombre");
  // La gran mayoria de las ordenes son de reparacion (Service), asi que
  // arranca preseleccionado en vez de en el primero alfabetico.
  const idxService = tiposOrden.findIndex((t) => t.nombre.toUpperCase() === "SERVICE");
  if (idxService >= 0) selMotivo.selectedIndex = idxService;
  const selPrioridad = selectFrom(prioridades, "nombre");
  const inputFechaEstimada = el("input", { type: "date" }, []);

  function actualizarFechaEstimada() {
    const p = prioridades[selPrioridad.selectedIndex];
    if (!p) return;
    const fecha = new Date();
    fecha.setDate(fecha.getDate() + p.dias);
    inputFechaEstimada.value = fecha.toISOString().slice(0, 10);
  }
  selPrioridad.addEventListener("change", actualizarFechaEstimada);
  actualizarFechaEstimada();

  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Motivo", selMotivo),
    labeled("Prioridad", selPrioridad),
    labeled("Fecha estimada de entrega", inputFechaEstimada),
  ]));

  // --- Cliente con autocompletado ---
  const clienteInput = el("input", { placeholder: "Buscar cliente por nombre o RUC..." }, []);
  const clienteResults = el("div", { class: "autocomplete-results", style: "display:none" }, []);
  const clienteHint = el("p", { class: "field-hint" }, [""]);

  let clienteItems = []; // [{ el, cliente }] en el orden mostrado, para navegar con flechas
  let clienteActiveIndex = -1;

  function clienteResultsAbiertos() {
    return clienteResults.style.display !== "none" && clienteItems.length > 0;
  }

  function setClienteActive(idx) {
    if (clienteActiveIndex >= 0 && clienteItems[clienteActiveIndex]) {
      clienteItems[clienteActiveIndex].el.classList.remove("active");
    }
    clienteActiveIndex = idx;
    if (clienteActiveIndex >= 0 && clienteItems[clienteActiveIndex]) {
      const activeEl = clienteItems[clienteActiveIndex].el;
      activeEl.classList.add("active");
      activeEl.scrollIntoView({ block: "nearest" });
    }
  }

  function seleccionarCliente(c) {
    clienteSeleccionado = c;
    clienteInput.value = c.nombre;
    clienteResults.style.display = "none";
    clienteItems = [];
    clienteActiveIndex = -1;
  }

  clienteInput.addEventListener("input", debounce(async () => {
    clienteSeleccionado = null;
    clienteActiveIndex = -1;
    const q = clienteInput.value.trim();
    if (q.length < 2) { clienteResults.style.display = "none"; clienteHint.textContent = ""; clienteItems = []; return; }
    try {
      const res = await Api.clientesBuscar(q);
      clienteResults.innerHTML = "";
      clienteItems = [];
      if (!res || res.length === 0) {
        clienteResults.style.display = "none";
        clienteHint.textContent = "Sin resultados: se cargara como cliente ocasional con este nombre.";
        return;
      }
      clienteHint.textContent = "";
      for (const c of res) {
        const item = el("div", { class: "autocomplete-item" }, [c.nombre]);
        item.addEventListener("click", () => seleccionarCliente(c));
        item.addEventListener("mouseenter", () => setClienteActive(clienteItems.findIndex((it) => it.el === item)));
        clienteResults.appendChild(item);
        clienteItems.push({ el: item, cliente: c });
      }
      clienteResults.style.display = "block";
    } catch (err) {
      clienteResults.style.display = "none";
    }
  }, 300));

  clienteInput.addEventListener("keydown", (ev) => {
    if (!clienteResultsAbiertos()) return;
    if (ev.key === "ArrowDown") {
      ev.preventDefault();
      setClienteActive(Math.min(clienteActiveIndex + 1, clienteItems.length - 1));
    } else if (ev.key === "ArrowUp") {
      ev.preventDefault();
      setClienteActive(Math.max(clienteActiveIndex - 1, 0));
    } else if (ev.key === "Enter") {
      if (clienteActiveIndex >= 0) {
        ev.preventDefault();
        seleccionarCliente(clienteItems[clienteActiveIndex].cliente);
      }
    } else if (ev.key === "Escape") {
      clienteResults.style.display = "none";
      clienteItems = [];
      clienteActiveIndex = -1;
    }
  });

  card.appendChild(el("div", { class: "field" }, [
    el("div", { class: "flex-between" }, [
      el("label", { style: "margin-bottom:0" }, ["Cliente"]),
      el("a", { href: "#", onclick: (e) => { e.preventDefault(); abrirModalNuevoCliente(); } }, ["+ Nuevo cliente"]),
    ]),
    el("div", { class: "autocomplete" }, [clienteInput, clienteResults]),
    clienteHint,
  ]));

  // Alta rapida de cliente sin salir de Nueva orden (ver tambien la
  // pantalla completa de administracion en #/clientes, con mas campos
  // y busqueda/edicion/baja).
  function abrirModalNuevoCliente() {
    const inputNombre = el("input", {}, []);
    const inputRUC = el("input", {}, []);
    const inputDireccion = el("input", {}, []);
    const inputTelefono = el("input", {}, []);
    const inputEmail = el("input", {}, []);
    const btnCrear = el("button", { class: "primary", onclick: crear }, ["Crear cliente"]);

    const modal = el("div", {}, [
      el("p", { class: "card-title" }, ["Nuevo cliente"]),
      el("div", { class: "field" }, [el("label", {}, ["Nombre"]), inputNombre]),
      el("div", { class: "grid-2 field" }, [
        el("div", {}, [el("label", {}, ["RUC"]), inputRUC]),
        el("div", {}, [el("label", {}, ["Direccion"]), inputDireccion]),
      ]),
      el("div", { class: "grid-2 field" }, [
        el("div", {}, [el("label", {}, ["Telefono"]), inputTelefono]),
        el("div", {}, [el("label", {}, ["Email"]), inputEmail]),
      ]),
      el("div", { style: "display:flex;justify-content:flex-end;gap:8px" }, [
        el("button", { onclick: cerrarModal }, ["Cancelar"]),
        btnCrear,
      ]),
    ]);
    abrirModal(modal);
    inputNombre.focus();

    async function crear() {
      if (!inputNombre.value.trim()) {
        showError(modal, "El nombre es obligatorio.");
        return;
      }
      btnCrear.disabled = true;
      btnCrear.textContent = "Creando...";
      try {
        const res = await Api.crearCliente({
          nombre: inputNombre.value.trim(),
          ruc: inputRUC.value.trim() || null,
          direccion: inputDireccion.value.trim() || null,
          telefono: inputTelefono.value.trim() || null,
          email: inputEmail.value.trim() || null,
        });
        clienteSeleccionado = { id: res.id, nombre: inputNombre.value.trim() };
        clienteInput.value = inputNombre.value.trim();
        clienteResults.style.display = "none";
        clienteHint.textContent = "";
        cerrarModal();
      } catch (err) {
        showError(modal, err.message);
        btnCrear.disabled = false;
        btnCrear.textContent = "Crear cliente";
      }
    }
  }

  // --- Recibido por / N° de serie ---
  const selRecibidoPor = selectFrom(empleados, (e) => e.nombre + " " + e.apellido);
  if (empleadoActual) {
    const idx = empleados.findIndex((e) => e.id === empleadoActual.id);
    if (idx >= 0) selRecibidoPor.selectedIndex = idx;
  }
  const inputNroSerie = el("input", { placeholder: "Opcional" }, []);

  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Recibido por", selRecibidoPor, "Por defecto quien esta logueado, editable."),
    labeled("N° de serie del equipo", inputNroSerie),
  ]));

  // --- Tipo de equipo / Marca / Modelo (crear al vuelo, en cascada) ---
  const selCategoria = el("select", {}, [el("option", { value: "" }, ["— Todos —"])]);
  for (const c of categoriasEquipo) selCategoria.appendChild(el("option", { value: c.id }, [c.nombre]));

  const selMarca = el("select", {}, [el("option", { value: "" }, ["— seleccionar o escribir abajo —"])]);
  for (const m of marcas) selMarca.appendChild(el("option", { value: m.id }, [m.nombre]));
  const inputMarcaNueva = el("input", { placeholder: "O escribir marca nueva..." }, []);

  const selModelo = el("select", { disabled: true }, [el("option", { value: "" }, ["— elegir marca primero —"])]);
  const inputModeloNuevo = el("input", { placeholder: "O escribir modelo nuevo..." }, []);

  async function recargarMarcas() {
    const marcaActual = selMarca.value;
    let lista = [];
    try {
      lista = await Api.marcas(selCategoria.value || null);
    } catch (err) {
      lista = [];
    }
    selMarca.innerHTML = "";
    selMarca.appendChild(el("option", { value: "" }, ["— seleccionar o escribir abajo —"]));
    for (const m of lista) selMarca.appendChild(el("option", { value: m.id }, [m.nombre]));
    selMarca.value = lista.some((m) => String(m.id) === marcaActual) ? marcaActual : "";
  }

  async function recargarModelos() {
    selModelo.innerHTML = "";
    if (!selMarca.value) {
      selModelo.appendChild(el("option", { value: "" }, ["— elegir marca primero —"]));
      selModelo.disabled = true;
      return;
    }
    let lista = [];
    try {
      lista = await Api.modelos(selMarca.value, selCategoria.value || null);
    } catch (err) {
      lista = [];
    }
    selModelo.appendChild(el("option", { value: "" }, ["— seleccionar o escribir abajo —"]));
    for (const m of lista) selModelo.appendChild(el("option", { value: m.id }, [m.nombre]));
    selModelo.disabled = false;
  }

  selCategoria.addEventListener("change", async () => {
    await recargarMarcas();
    await recargarModelos();
  });
  selMarca.addEventListener("change", recargarModelos);
  inputMarcaNueva.addEventListener("input", () => {
    if (inputMarcaNueva.value.trim()) {
      selModelo.innerHTML = "";
      selModelo.appendChild(el("option", { value: "" }, ["— escribir modelo nuevo abajo —"]));
      selModelo.disabled = true;
    } else {
      recargarModelos();
    }
  });

  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Tipo de equipo", selCategoria),
    labeled("Marca", el("div", {}, [selMarca, el("div", { style: "margin-top:6px" }, [inputMarcaNueva])])),
    labeled("Modelo", el("div", {}, [selModelo, el("div", { style: "margin-top:6px" }, [inputModeloNuevo])])),
  ]));

  // --- Falla ---
  const textFalla = el("textarea", { rows: "2", placeholder: "No funciona, no enciende..." }, []);
  card.appendChild(el("div", { class: "field" }, [el("label", {}, ["Falla reportada"]), textFalla]));

  // --- Accesorios / Estado equipo ---
  const textAccesorios = el("textarea", { rows: "2", placeholder: "Cable, cargador, funda..." }, []);
  const textEstadoEquipo = el("textarea", { rows: "2", placeholder: "Boton de encendido roto, rayones en tapa..." }, []);

  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Accesorios que trae", textAccesorios),
    labeled("Estado fisico del equipo", textEstadoEquipo, "Deja constancia del estado al ingreso, evita reclamos."),
  ]));

  // --- Acciones ---
  const btnGuardar = el("button", { class: "primary", onclick: guardar }, ["Guardar orden"]);
  card.appendChild(el("div", { style: "display:flex;justify-content:flex-end;gap:8px" }, [
    el("button", { onclick: () => (location.hash = "#/ordenes") }, ["Cancelar"]),
    btnGuardar,
  ]));

  function labeled(text, control, hint) {
    const children = [el("label", {}, [text]), control];
    if (hint) children.push(el("p", { class: "field-hint" }, [hint]));
    return el("div", {}, children);
  }

  function selectFrom(items, key) {
    const sel = el("select", {}, []);
    for (const item of items) {
      const label = typeof key === "function" ? key(item) : item[key];
      sel.appendChild(el("option", { value: item.id }, [label]));
    }
    return sel;
  }

  async function guardar() {
    if (!clienteInput.value.trim()) {
      showError(card, "Debe indicar un cliente.");
      return;
    }
    if (!textFalla.value.trim()) {
      showError(card, "Debe describir la falla reportada.");
      return;
    }

    btnGuardar.disabled = true;
    btnGuardar.textContent = "Guardando...";

    try {
      let modeloId = null;
      const marcaNombre = inputMarcaNueva.value.trim();
      const modeloNombre = inputModeloNuevo.value.trim();
      const categoriaEquipoId = selCategoria.value ? parseInt(selCategoria.value, 10) : null;

      let marcaId = selMarca.value ? parseInt(selMarca.value, 10) : null;
      if (marcaNombre) {
        const r = await Api.resolverMarca(marcaNombre);
        marcaId = r.id;
      }
      if (marcaId) {
        if (modeloNombre) {
          const r = await Api.resolverModelo(marcaId, modeloNombre, categoriaEquipoId);
          modeloId = r.id;
        } else if (selModelo.value) {
          modeloId = parseInt(selModelo.value, 10);
        }
      }

      const payload = {
        tipo_orden_id: parseInt(tiposOrden[selMotivo.selectedIndex].id, 10),
        prioridad_id: parseInt(prioridades[selPrioridad.selectedIndex].id, 10),
        numero_serie: inputNroSerie.value.trim() || null,
        modelo_id: modeloId,
        falla_reportada: textFalla.value.trim(),
        accesorios: textAccesorios.value.trim() || null,
        estado_equipo_observ: textEstadoEquipo.value.trim() || null,
      };

      if (clienteSeleccionado) {
        payload.cliente_id = clienteSeleccionado.id;
      } else {
        payload.cliente_ocasional_nombre = clienteInput.value.trim();
      }

      const res = await Api.crearOrden(payload);
      location.hash = "#/ordenes/" + res.id;
    } catch (err) {
      showError(card, err.message);
      btnGuardar.disabled = false;
      btnGuardar.textContent = "Guardar orden";
    }
  }
}
