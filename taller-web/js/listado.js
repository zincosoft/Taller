let listadoFiltroEstado = "pendientes"; // pendientes | terminadas | todas
let listadoSoloMias = false; // si esta activo, filtra por asignado_id = usuario logueado, sin importar el tab
let listadoBusqueda = "";
let estadosCache = null;
let listadoOrdenColumna = null; // key de LISTADO_COLUMNAS, o null = orden por defecto (del servidor)
let listadoOrdenAsc = true;
let listadoOrdenesVisibles = []; // ultimo resultado filtrado+ordenado, para exportar exactamente lo que se ve

// Columnas de la grilla: cada una sabe como leer su valor de una orden
// para poder ordenar al hacer click en el encabezado.
const LISTADO_COLUMNAS = [
  { key: "id", label: "N°", get: (o) => o.id },
  { key: "cliente", label: "Cliente", get: (o) => (o.cliente_nombre || "").toLowerCase() },
  { key: "tipo_equipo", label: "Tipo de equipo", get: (o) => (o.categoria_equipo_nombre || "").toLowerCase() },
  { key: "equipo", label: "Marca y modelo", get: (o) => ((o.marca_nombre || "") + " " + (o.modelo_nombre || "")).trim().toLowerCase() },
  { key: "motivo", label: "Motivo", get: (o) => (o.tipo_orden_nombre || "").toLowerCase() },
  { key: "ingreso", label: "Ingreso", get: (o) => o.fecha_ingreso || "" },
  { key: "estado", label: "Estado", get: (o) => (o.estado_nombre || "").toLowerCase() },
  { key: "asignado", label: "Asignado", get: (o) => (o.empleado_asignado || "").toLowerCase() },
];

async function renderListado() {
  app.innerHTML = "";
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);




  const tabs = el("div", { class: "flex-between mb-16" }, [
    el("div", { class: "flex-gap" }, [
      tabButton("pendientes", "Pendientes"),
      tabButton("terminadas", "Terminadas"),
      tabButton("fil_x_prioridad", "Por prioridad"),
      tabButton("todas", "Todas"),
    ]),
    el("div", { class: "flex-gap" }, [
      el("button", { onclick: exportarPDF }, ["Exportar PDF"]),
      el("button", { onclick: exportarExcel }, ["Exportar Excel"]),
      el("button", { class: "primary", onclick: () => (location.hash = "#/ordenes/nueva") }, ["+ Nueva orden"]),
    ]),
  ]);
  page.appendChild(tabs);

  // "Asignado a mi": se combina con cualquiera de los tabs de arriba
  // (Pendientes/Terminadas/Por prioridad/Todas), no es un tab mas.
  const empleadoActual = Auth.getEmpleado();
  const chkSoloMias = el("input", { type: "checkbox" }, []);
  chkSoloMias.checked = listadoSoloMias;
  chkSoloMias.addEventListener("change", () => {
    listadoSoloMias = chkSoloMias.checked;
    cargarListado(tableWrap);
  });
  const nombreUsuarioActual = empleadoActual ? empleadoActual.nombre + " " + empleadoActual.apellido : "—";
  page.appendChild(toggleSwitch(chkSoloMias, "Ver solo asignadas a: " + nombreUsuarioActual, "margin-bottom:12px"));

  const search = el("input", {
    type: "search",
    placeholder: "Buscar por cliente, equipo, marca, estado, N° de serie o numero de orden",
    style: "margin-bottom:16px",
    value: listadoBusqueda,
    oninput: debounce((e) => {
      listadoBusqueda = e.target.value;
      cargarListado(tableWrap);
    }, 300),
  }, []);
  page.appendChild(search);

  const tableWrap = el("div", { class: "table-wrap" }, [
    el("div", { class: "empty-state" }, ["Cargando ordenes..."]),
  ]);
  page.appendChild(tableWrap);

  if (!estadosCache) {
    try { estadosCache = await Api.estados(); } catch (_) { estadosCache = []; }
  }

  await cargarListado(tableWrap);

  function tabButton(value, label) {
    return el("button", {
      class: "tab" + (listadoFiltroEstado === value ? " active" : ""),
      onclick: () => {
        listadoFiltroEstado = value;
        renderListado(); // re-render directo: cambiar de tab no siempre cambia el hash
      },
    }, [label]);
  }
}

async function cargarListado(container) {
  container.innerHTML = "";
  container.appendChild(el("div", { class: "empty-state" }, ["Cargando ordenes..."]));

  try {
    const filtros = {};
    if (listadoFiltroEstado === "pendientes") {
      const pendiente = estadosCache.find((e) => !e.es_finalizado);
      if (pendiente) filtros.estado_id = pendiente.id;
    } else if (listadoFiltroEstado === "terminadas") {
      const terminada = estadosCache.find((e) => e.es_finalizado);
      if (terminada) filtros.estado_id = terminada.id;
    } else if (listadoFiltroEstado === "fil_x_prioridad") {
      filtros.fil_x_prioridad = 1;
    }
    if (listadoSoloMias) {
      const empleadoActual = Auth.getEmpleado();
      if (empleadoActual) filtros.asignado_id = empleadoActual.id;
    }

    let ordenes = await Api.ordenes(filtros);
    ordenes = ordenes || [];

    if (listadoBusqueda) {
      const q = listadoBusqueda.toLowerCase();
      ordenes = ordenes.filter((o) =>
        String(o.id).includes(q) ||
        (o.cliente_nombre || "").toLowerCase().includes(q) ||
        (o.numero_serie || "").toLowerCase().includes(q) ||
        (o.marca_nombre || "").toLowerCase().includes(q) ||
        (o.modelo_nombre || "").toLowerCase().includes(q) ||
        (o.categoria_equipo_nombre || "").toLowerCase().includes(q) ||
        (o.estado_nombre || "").toLowerCase().includes(q) ||
        (o.subestado_descripcion || "").toLowerCase().includes(q) ||
        (o.empleado_asignado || "").toLowerCase().includes(q)
      );
    }

    if (listadoOrdenColumna) {
      const col = LISTADO_COLUMNAS.find((c) => c.key === listadoOrdenColumna);
      if (col) {
        ordenes = [...ordenes].sort((a, b) => {
          const va = col.get(a);
          const vb = col.get(b);
          if (va < vb) return listadoOrdenAsc ? -1 : 1;
          if (va > vb) return listadoOrdenAsc ? 1 : -1;
          return 0;
        });
      }
    }

    listadoOrdenesVisibles = ordenes;

    container.innerHTML = "";

    if (ordenes.length === 0) {
      container.appendChild(el("div", { class: "empty-state" }, ["No hay ordenes para este filtro."]));
      return;
    }

    const table = el("table", {}, [
      el("tr", {}, LISTADO_COLUMNAS.map((c) => {
        const activa = listadoOrdenColumna === c.key;
        return el("th", {
          class: "sortable" + (activa ? " active" : ""),
          onclick: () => {
            if (listadoOrdenColumna === c.key) {
              listadoOrdenAsc = !listadoOrdenAsc;
            } else {
              listadoOrdenColumna = c.key;
              listadoOrdenAsc = true;
            }
            cargarListado(container);
          },
        }, [c.label, activa ? (listadoOrdenAsc ? " ▲" : " ▼") : ""]);
      })),
    ]);

    for (const o of ordenes) {
      const equipo = [o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "—";
      const row = el("tr", {
        class: "clickable",
        onclick: () => (location.hash = "#/ordenes/" + o.id),
      }, [
        el("td", {}, [String(o.id)]),
        el("td", {}, [o.cliente_nombre || "—"]),
        el("td", {}, [o.categoria_equipo_nombre || el("span", { class: "muted" }, ["—"])]),
        el("td", {}, [equipo]),
        el("td", {}, [o.tipo_orden_nombre || "—"]),
        el("td", {}, [fmtSoloFecha(o.fecha_ingreso)]),
        el("td", {}, [
          el("span", { class: "badge " + claseBadgeEstado(o.estado_nombre) }, [o.estado_nombre || "—"]),
          " ",
          el("span", { class: "badge " + claseBadgeSubestado(o.subestado_descripcion) }, [o.subestado_descripcion || "—"]),
        ]),
        el("td", {}, [o.empleado_asignado || el("span", { class: "muted" }, ["—"])]),
      ]);
      table.appendChild(row);
    }

    container.appendChild(table);
  } catch (err) {
    container.innerHTML = "";
    showError(container, err.message);
  }
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

// --- Exportar el listado actualmente visible (mismo filtro/busqueda/orden que la grilla) ---

const TAB_LABELS = { pendientes: "Pendientes", terminadas: "Terminadas", fil_x_prioridad: "Por prioridad", todas: "Todas" };

function condicionActual() {
  let cond = TAB_LABELS[listadoFiltroEstado] || "Todas";
  if (listadoSoloMias) {
    const empleadoActual = Auth.getEmpleado();
    cond += " · Ver solo asignado a:" + (empleadoActual ? " " + empleadoActual.nombre + " " + empleadoActual.apellido: "");
  }
  if (listadoBusqueda) cond += ` · busqueda: "${listadoBusqueda}"`;
  return cond;
}

function precioTexto(o) {
  if (o.precio2 == null) return "";
  return (o.moneda_simbolo || "$") + " " + Number(o.precio2).toLocaleString("es-UY", { maximumFractionDigits: 0 });
}

function csvEscape(v) {
  const s = String(v ?? "");
  return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function descargarArchivo(nombre, contenido, tipo) {
  const blob = new Blob([contenido], { type: tipo });
  const url = URL.createObjectURL(blob);
  const a = el("a", { href: url, download: nombre }, []);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportarExcel() {
  if (listadoOrdenesVisibles.length === 0) return;
  const headers = ["N°", "Motivo", "Producto", "Cliente", "Fecha", "Fec. Est.", "Precio 2", "Asignado"];
  const filas = listadoOrdenesVisibles.map((o) => [
    o.id,
    o.tipo_orden_nombre || "",
    [o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "",
    o.cliente_nombre || "",
    fmtSoloFecha(o.fecha_ingreso),
    fmtSoloFecha(o.fecha_estimada),
    precioTexto(o),
    o.empleado_asignado || "",
  ]);
  const csv = [headers, ...filas].map((fila) => fila.map(csvEscape).join(";")).join("\r\n");
  const BOM = String.fromCharCode(0xfeff); // para que Excel detecte UTF-8 y no rompa los acentos
  descargarArchivo("listado-ordenes.csv", BOM + csv, "text/csv;charset=utf-8;");
}

function exportarPDF() {
  if (listadoOrdenesVisibles.length === 0) return;

  const filas = listadoOrdenesVisibles.map((o) => el("tr", {}, [
    el("td", {}, [String(o.id)]),
    el("td", {}, [o.tipo_orden_nombre || "—"]),
    el("td", {}, [[o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "—"]),
    el("td", {}, [o.cliente_nombre || "—"]),
    el("td", {}, [fmtSoloFecha(o.fecha_ingreso)]),
    el("td", {}, [fmtSoloFecha(o.fecha_estimada)]),
    el("td", { class: "reporte-num" }, [precioTexto(o)]),
    el("td", {}, [o.empleado_asignado || "—"]),
  ]));

  const reporte = el("div", { id: "reporte-imprimir" }, [
    el("div", { class: "reporte-header" }, [
      el("div", { class: "reporte-marca" }, [
        el("div", { class: "reporte-marca-nombre" }, ["NETSON"]),
        el("div", { class: "reporte-marca-tagline" }, ["Printers & Computers"]),
      ]),
      el("div", { class: "reporte-meta" }, [
        el("div", {}, [new Date().toLocaleDateString("es-UY", { day: "2-digit", month: "long", year: "numeric" })]),
        el("div", {}, ["Condicion: " + condicionActual()]),
      ]),
    ]),
    el("h1", { class: "reporte-titulo" }, ["Listado de Ordenes"]),
    el("table", { class: "reporte-tabla" }, [
      el("tr", {}, [
        el("th", {}, ["N°"]), el("th", {}, ["Motivo"]), el("th", {}, ["Producto"]),
        el("th", {}, ["Cliente"]), el("th", {}, ["Fecha"]), el("th", {}, ["Fec. Est."]),
        el("th", {}, ["Precio 2"]), el("th", {}, ["Asignado"]),
      ]),
      ...filas,
    ]),
  ]);

  const anterior = document.getElementById("reporte-imprimir");
  if (anterior) anterior.remove();
  document.body.appendChild(reporte);

  window.print();
}
