let clientesBusqueda = "";
let clientesMostrarInactivos = false;

async function renderClientes() {
  app.innerHTML = "";
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  page.appendChild(el("div", { class: "flex-between mb-16" }, [
    el("p", { class: "card-title", style: "margin:0" }, ["Clientes"]),
    el("button", { class: "primary", onclick: () => (location.hash = "#/clientes/nuevo") }, ["+ Nuevo cliente"]),
  ]));

  const search = el("input", {
    type: "search",
    placeholder: "Buscar por nombre o RUC...",
    style: "margin-bottom:12px",
    value: clientesBusqueda,
    oninput: debounce((e) => {
      clientesBusqueda = e.target.value;
      cargarClientes(tableWrap);
    }, 300),
  }, []);
  page.appendChild(search);

  const chkInactivos = el("input", { type: "checkbox" }, []);
  chkInactivos.checked = clientesMostrarInactivos;
  chkInactivos.addEventListener("change", () => {
    clientesMostrarInactivos = chkInactivos.checked;
    cargarClientes(tableWrap);
  });
  page.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:16px;cursor:pointer" }, [
    chkInactivos, "Mostrar clientes inactivos",
  ]));

  const tableWrap = el("div", { class: "table-wrap" }, [
    el("div", { class: "empty-state" }, ["Cargando clientes..."]),
  ]);
  page.appendChild(tableWrap);

  await cargarClientes(tableWrap);
}

async function cargarClientes(container) {
  container.innerHTML = "";
  container.appendChild(el("div", { class: "empty-state" }, ["Cargando clientes..."]));

  try {
    const filtros = { todos: clientesMostrarInactivos ? "1" : undefined };
    if (clientesBusqueda) filtros.q = clientesBusqueda;
    let clientes = await Api.clientes(filtros);
    clientes = clientes || [];

    container.innerHTML = "";

    if (clientes.length === 0) {
      container.appendChild(el("div", { class: "empty-state" }, ["No hay clientes para este filtro."]));
      return;
    }

    const table = el("table", {}, [
      el("tr", {}, [
        el("th", {}, ["Nombre"]),
        el("th", {}, ["RUC"]),
        el("th", {}, ["Direccion"]),
        el("th", {}, ["Telefono"]),
        el("th", {}, ["Email"]),
        el("th", {}, ["Estado"]),
        el("th", {}, [""]),
      ]),
    ]);

    for (const c of clientes) {
      table.appendChild(el("tr", {}, [
        el("td", { class: "clickable", onclick: () => (location.hash = "#/clientes/" + c.id) }, [c.nombre]),
        el("td", {}, [c.ruc || "—"]),
        el("td", {}, [c.direccion || "—"]),
        el("td", {}, [c.telefono || "—"]),
        el("td", {}, [c.email || "—"]),
        el("td", {}, [
          c.activo
            ? el("span", { class: "badge success" }, ["Activo"])
            : el("span", { class: "badge neutral" }, ["Inactivo"]),
        ]),
        el("td", { style: "text-align:right;white-space:nowrap" }, [
          el("button", { onclick: () => (location.hash = "#/clientes/" + c.id) }, ["Editar"]),
          " ",
          c.activo
            ? el("button", { onclick: () => darDeBajaCliente(c, container) }, ["Eliminar"])
            : el("button", { onclick: () => reactivarCliente(c, container) }, ["Reactivar"]),
        ]),
      ]));
    }

    container.appendChild(table);
  } catch (err) {
    container.innerHTML = "";
    showError(container, err.message);
  }
}

async function darDeBajaCliente(cliente, container) {
  if (!confirm(`¿Dar de baja a "${cliente.nombre}"? Va a dejar de aparecer en la busqueda de Nueva orden.`)) return;
  try {
    await Api.eliminarCliente(cliente.id);
    cargarClientes(container);
  } catch (err) {
    showError(container, err.message);
  }
}

async function reactivarCliente(cliente, container) {
  try {
    await Api.actualizarCliente(cliente.id, {
      nombre: cliente.nombre,
      razon_social: cliente.razon_social || null,
      ruc: cliente.ruc || null,
      direccion: cliente.direccion || null,
      localidad_id: cliente.localidad_id || null,
      telefono: cliente.telefono || null,
      email: cliente.email || null,
      activo: true,
    });
    cargarClientes(container);
  } catch (err) {
    showError(container, err.message);
  }
}

// --- Alta / edicion de cliente ---

async function renderClienteForm(clienteId) {
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  const card = el("div", { class: "card" }, [
    el("div", { class: "empty-state" }, ["Cargando..."]),
  ]);
  page.appendChild(card);

  let cliente = null;
  let localidades = [];
  let rubros = [];
  try {
    [localidades, rubros] = await Promise.all([Api.localidades(), Api.rubros()]);
    if (clienteId) cliente = await Api.cliente(clienteId);
  } catch (err) {
    card.innerHTML = "";
    showError(card, err.message);
    return;
  }

  card.innerHTML = "";
  card.appendChild(el("p", { class: "card-title" }, [clienteId ? "Editar cliente" : "Nuevo cliente"]));

  const inputNombre = el("input", { value: (cliente && cliente.nombre) || "" }, []);
  const inputRazonSocial = el("input", { value: (cliente && cliente.razon_social) || "" }, []);
  const inputRUC = el("input", { value: (cliente && cliente.ruc) || "" }, []);
  const inputDireccion = el("input", { value: (cliente && cliente.direccion) || "" }, []);
  const inputTelefono = el("input", { value: (cliente && cliente.telefono) || "" }, []);
  const inputEmail = el("input", { value: (cliente && cliente.email) || "" }, []);

  const selLocalidad = el("select", {}, [el("option", { value: "" }, ["— sin especificar —"])]);
  for (const loc of localidades) selLocalidad.appendChild(el("option", { value: loc.id }, [loc.nombre]));
  if (cliente && cliente.localidad_id) selLocalidad.value = cliente.localidad_id;

  const selRubro = el("select", {}, [el("option", { value: "" }, ["— sin especificar —"])]);
  for (const rub of rubros) selRubro.appendChild(el("option", { value: rub.id }, [rub.nombre]));
  if (cliente && cliente.rubro_id) selRubro.value = cliente.rubro_id;

  const chkActivo = el("input", { type: "checkbox" }, []);
  chkActivo.checked = cliente ? cliente.activo : true;

  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Nombre", inputNombre),
    labeled("Razon social", inputRazonSocial),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("RUC", inputRUC),
    labeled("Direccion", inputDireccion),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Localidad", selLocalidad),
    labeled("Rubro", selRubro),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Telefono", inputTelefono),
    labeled("Email", inputEmail),
  ]));
  if (clienteId) {
    card.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:12px;cursor:pointer" }, [
      chkActivo, "Cliente activo",
    ]));
  }

  const btnGuardar = el("button", { class: "primary", onclick: guardar }, ["Guardar"]);
  card.appendChild(el("div", { style: "display:flex;justify-content:flex-end;gap:8px" }, [
    el("button", { onclick: () => (location.hash = "#/clientes") }, ["Cancelar"]),
    btnGuardar,
  ]));

  function labeled(text, control) {
    return el("div", {}, [el("label", {}, [text]), control]);
  }

  async function guardar() {
    if (!inputNombre.value.trim()) {
      showError(card, "El nombre es obligatorio.");
      return;
    }

    btnGuardar.disabled = true;
    btnGuardar.textContent = "Guardando...";

    const data = {
      nombre: inputNombre.value.trim(),
      razon_social: inputRazonSocial.value.trim() || null,
      ruc: inputRUC.value.trim() || null,
      direccion: inputDireccion.value.trim() || null,
      localidad_id: selLocalidad.value ? parseInt(selLocalidad.value, 10) : null,
      rubro_id: selRubro.value ? parseInt(selRubro.value, 10) : null,
      telefono: inputTelefono.value.trim() || null,
      email: inputEmail.value.trim() || null,
    };

    try {
      if (clienteId) {
        data.activo = chkActivo.checked;
        await Api.actualizarCliente(clienteId, data);
      } else {
        await Api.crearCliente(data);
      }
      location.hash = "#/clientes";
    } catch (err) {
      showError(card, err.message);
      btnGuardar.disabled = false;
      btnGuardar.textContent = "Guardar";
    }
  }
}
