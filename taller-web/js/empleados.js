let empleadosBusqueda = "";
let empleadosMostrarInactivos = false;

async function renderEmpleados() {
  app.innerHTML = "";
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  page.appendChild(el("div", { class: "flex-between mb-16" }, [
    el("p", { class: "card-title", style: "margin:0" }, ["Usuarios / Empleados"]),
    el("button", { class: "primary", onclick: () => (location.hash = "#/empleados/nuevo") }, ["+ Nuevo empleado"]),
  ]));

  const search = el("input", {
    type: "search",
    placeholder: "Buscar por nombre, apellido o usuario...",
    style: "margin-bottom:12px",
    value: empleadosBusqueda,
    oninput: debounce((e) => {
      empleadosBusqueda = e.target.value;
      cargarEmpleados(tableWrap);
    }, 300),
  }, []);
  page.appendChild(search);

  const chkInactivos = el("input", { type: "checkbox" }, []);
  chkInactivos.checked = empleadosMostrarInactivos;
  chkInactivos.addEventListener("change", () => {
    empleadosMostrarInactivos = chkInactivos.checked;
    cargarEmpleados(tableWrap);
  });
  page.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:16px;cursor:pointer" }, [
    chkInactivos, "Mostrar empleados inactivos",
  ]));

  const tableWrap = el("div", { class: "table-wrap" }, [
    el("div", { class: "empty-state" }, ["Cargando empleados..."]),
  ]);
  page.appendChild(tableWrap);

  await cargarEmpleados(tableWrap);
}

async function cargarEmpleados(container) {
  container.innerHTML = "";
  container.appendChild(el("div", { class: "empty-state" }, ["Cargando empleados..."]));

  try {
    let empleados = await Api.empleados(empleadosMostrarInactivos ? { todos: "1" } : {});
    empleados = empleados || [];

    if (empleadosBusqueda) {
      const q = empleadosBusqueda.toLowerCase();
      empleados = empleados.filter((e) =>
        e.nombre.toLowerCase().includes(q) ||
        e.apellido.toLowerCase().includes(q) ||
        e.login.toLowerCase().includes(q)
      );
    }

    container.innerHTML = "";

    if (empleados.length === 0) {
      container.appendChild(el("div", { class: "empty-state" }, ["No hay empleados para este filtro."]));
      return;
    }

    const table = el("table", {}, [
      el("tr", {}, [
        el("th", {}, ["Nombre"]),
        el("th", {}, ["Usuario"]),
        el("th", {}, ["Categoria"]),
        el("th", {}, ["Celular"]),
        el("th", {}, ["Email"]),
        el("th", {}, ["Estado"]),
        el("th", {}, [""]),
      ]),
    ]);

    const empleadoActual = Auth.getEmpleado();

    for (const e of empleados) {
      const esUnoMismo = empleadoActual && e.id === empleadoActual.id;
      const nombreCell = esUnoMismo
        ? el("td", { class: "clickable", onclick: () => (location.hash = "#/empleados/" + e.id) }, [e.nombre + " " + e.apellido])
        : el("td", {}, [e.nombre + " " + e.apellido]);

      table.appendChild(el("tr", {}, [
        nombreCell,
        el("td", {}, [e.login]),
        el("td", {}, [e.categoria_descripcion || "—"]),
        el("td", {}, [e.celular || "—"]),
        el("td", {}, [e.email || "—"]),
        el("td", {}, [
          e.activo
            ? el("span", { class: "badge success" }, ["Activo"])
            : el("span", { class: "badge neutral" }, ["Inactivo"]),
        ]),
        el("td", { style: "text-align:right;white-space:nowrap" }, [
          esUnoMismo ? el("button", { onclick: () => (location.hash = "#/empleados/" + e.id) }, ["Editar"]) : null,
          esUnoMismo ? " " : null,
          e.activo
            ? el("button", { onclick: () => darDeBajaEmpleado(e, container) }, ["Eliminar"])
            : el("button", { onclick: () => reactivarEmpleado(e, container) }, ["Reactivar"]),
        ]),
      ]));
    }

    container.appendChild(table);
  } catch (err) {
    container.innerHTML = "";
    showError(container, err.message);
  }
}

async function darDeBajaEmpleado(empleado, container) {
  // El backend decide si es baja fisica (si nunca tuvo ordenes/avances
  // asociados) o logica (activo=false); desde aca no sabemos cual va a
  // pasar, asi que el mensaje cubre ambos casos.
  if (!confirm(`¿Dar de baja a "${empleado.nombre} ${empleado.apellido}"? Si nunca trabajo en ninguna orden se borra por completo; si ya tiene historial, queda inactivo (no va a poder iniciar sesion ni aparecer en los combos de tecnico).`)) return;
  try {
    await Api.eliminarEmpleado(empleado.id);
    cargarEmpleados(container);
  } catch (err) {
    showError(container, err.message);
  }
}

async function reactivarEmpleado(empleado, container) {
  try {
    await Api.reactivarEmpleado(empleado.id);
    cargarEmpleados(container);
  } catch (err) {
    showError(container, err.message);
  }
}

// --- Alta / edicion de empleado ---

async function renderEmpleadoForm(empleadoId) {
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  const card = el("div", { class: "card" }, [
    el("div", { class: "empty-state" }, ["Cargando..."]),
  ]);
  page.appendChild(card);

  // Nadie edita la ficha de otro empleado desde aca (lo aplica tambien
  // el backend, esto es solo para no ni siquiera mostrar el formulario).
  const empleadoActual = Auth.getEmpleado();
  if (empleadoId && (!empleadoActual || empleadoId !== empleadoActual.id)) {
    card.innerHTML = "";
    card.appendChild(el("p", { class: "card-title" }, ["No autorizado"]));
    card.appendChild(el("p", {}, ["Solo podes editar tu propia ficha de empleado."]));
    card.appendChild(el("button", { onclick: () => (location.hash = "#/empleados") }, ["← Volver"]));
    return;
  }

  let empleado = null;
  let categorias = [];
  try {
    categorias = await Api.categoriasEmpleado();
    if (empleadoId) empleado = await Api.empleado(empleadoId);
  } catch (err) {
    card.innerHTML = "";
    showError(card, err.message);
    return;
  }

  card.innerHTML = "";
  card.appendChild(el("p", { class: "card-title" }, [empleadoId ? "Editar empleado" : "Nuevo empleado"]));

  const inputNombre = el("input", { value: (empleado && empleado.nombre) || "" }, []);
  const inputApellido = el("input", { value: (empleado && empleado.apellido) || "" }, []);
  const inputLogin = el("input", { value: (empleado && empleado.login) || "" }, []);
  const inputPassword = el("input", {
    type: "password",
    placeholder: empleadoId ? "Dejar en blanco para no cambiarla" : "",
  }, []);
  const inputCargo = el("input", { value: (empleado && empleado.cargo) || "" }, []);
  const inputCelular = el("input", { value: (empleado && empleado.celular) || "" }, []);
  const inputEmail = el("input", { value: (empleado && empleado.email) || "" }, []);

  const selCategoria = el("select", {}, [el("option", { value: "" }, ["— sin especificar —"])]);
  for (const c of categorias) selCategoria.appendChild(el("option", { value: c.id }, [c.nombre]));
  if (empleado && empleado.categoria_id) selCategoria.value = empleado.categoria_id;

  const chkActivo = el("input", { type: "checkbox" }, []);
  chkActivo.checked = empleado ? empleado.activo : true;

  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Nombre", inputNombre),
    labeled("Apellido", inputApellido),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Usuario (login)", inputLogin),
    labeled("Contrasenia", inputPassword),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Categoria", selCategoria),
    labeled("Cargo", inputCargo),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    labeled("Celular", inputCelular),
    labeled("Email", inputEmail),
  ]));
  if (empleadoId) {
    card.appendChild(el("label", { style: "display:flex;align-items:center;gap:6px;font-size:13px;margin-bottom:12px;cursor:pointer" }, [
      chkActivo, "Empleado activo",
    ]));
  }

  const btnGuardar = el("button", { class: "primary", onclick: guardar }, ["Guardar"]);
  card.appendChild(el("div", { style: "display:flex;justify-content:flex-end;gap:8px" }, [
    el("button", { onclick: () => (location.hash = "#/empleados") }, ["Cancelar"]),
    btnGuardar,
  ]));

  function labeled(text, control) {
    return el("div", {}, [el("label", {}, [text]), control]);
  }

  async function guardar() {
    if (!inputNombre.value.trim() || !inputApellido.value.trim() || !inputLogin.value.trim()) {
      showError(card, "Nombre, apellido y usuario son obligatorios.");
      return;
    }
    if (!empleadoId && !inputPassword.value) {
      showError(card, "La contrasenia es obligatoria para un empleado nuevo.");
      return;
    }

    btnGuardar.disabled = true;
    btnGuardar.textContent = "Guardando...";

    const data = {
      nombre: inputNombre.value.trim(),
      apellido: inputApellido.value.trim(),
      categoria_id: selCategoria.value ? parseInt(selCategoria.value, 10) : null,
      cargo: inputCargo.value.trim() || null,
      celular: inputCelular.value.trim() || null,
      email: inputEmail.value.trim() || null,
      login: inputLogin.value.trim(),
      password: inputPassword.value,
    };

    try {
      if (empleadoId) {
        data.activo = chkActivo.checked;
        await Api.actualizarEmpleado(empleadoId, data);
      } else {
        await Api.crearEmpleado(data);
      }
      location.hash = "#/empleados";
    } catch (err) {
      showError(card, err.message);
      btnGuardar.disabled = false;
      btnGuardar.textContent = "Guardar";
    }
  }
}
