// Pantalla de Reportes: equivalente a frmReportes.frm en VB6. Combina
// hasta 14 filtros (todos opcionales, se combinan con AND en el
// backend) con 4 tipos de reporte. Los filtros y el tipo de reporte
// elegido tambien se usan para armar la caja "Condicion" que se
// imprime arriba de cada reporte, igual que el sistema original.

let reportesResultado = null; // ultimo resultado generado: { tipo, filas, condicion, desde, hasta }

async function renderReportes() {
  app.innerHTML = "";
  renderTopbar(app);
  const page = el("div", { class: "page" }, []);
  app.appendChild(page);

  const card = el("div", { class: "card" }, [el("div", { class: "empty-state" }, ["Cargando..."])]);
  page.appendChild(card);

  let tiposOrden, estados, ubicaciones, monedas, empleados, categoriasEquipo, marcas, departamentos;
  try {
    [tiposOrden, estados, ubicaciones, monedas, empleados, categoriasEquipo, marcas, departamentos] = await Promise.all([
      Api.tiposOrden(), Api.estados(), Api.ubicaciones(), Api.monedas(),
      Api.empleados(), Api.categoriasEquipo(), Api.marcas(), Api.departamentos(),
    ]);
  } catch (err) {
    card.innerHTML = "";
    showError(card, err.message);
    return;
  }

  card.innerHTML = "";
  card.appendChild(el("p", { class: "card-title" }, ["Reportes"]));
  card.appendChild(el("p", { class: "card-subtitle" }, ["Combina los filtros que necesites y elegi que reporte generar."]));

  // --- Filtros ---
  const inputNumeroOrden = el("input", { type: "number", placeholder: "N° Orden" }, []);
  const selTipoOrden = selectVacio("— Todos —", tiposOrden, "nombre");

  const inputCliente = el("input", { placeholder: "Buscar cliente..." }, []);
  const clienteResults = el("div", { class: "autocomplete-results", style: "display:none" }, []);
  let clienteId = null;
  inputCliente.addEventListener("input", debounce(async () => {
    clienteId = null;
    const q = inputCliente.value.trim();
    if (q.length < 2) { clienteResults.style.display = "none"; return; }
    try {
      const res = await Api.clientesBuscar(q);
      clienteResults.innerHTML = "";
      for (const c of res || []) {
        const item = el("div", { class: "autocomplete-item" }, [c.nombre]);
        item.addEventListener("click", () => {
          clienteId = c.id;
          inputCliente.value = c.nombre;
          clienteResults.style.display = "none";
        });
        clienteResults.appendChild(item);
      }
      clienteResults.style.display = (res && res.length) ? "block" : "none";
    } catch (_) { clienteResults.style.display = "none"; }
  }, 300));

  const selDepto = selectVacio("— Todos —", departamentos.map((d) => ({ id: d, nombre: d })), "nombre");
  const selLocalidad = selectVacio("— Todas —", [], "nombre");
  async function recargarLocalidades() {
    const locs = await Api.localidades(selDepto.value || null);
    const actual = selLocalidad.value;
    reemplazarOpciones(selLocalidad, "— Todas —", locs, "nombre");
    if (locs.some((l) => String(l.id) === actual)) selLocalidad.value = actual;
  }
  selDepto.addEventListener("change", recargarLocalidades);
  recargarLocalidades();

  const selEstado = selectVacio("— Todos —", estados, "nombre");
  const selSubestado = selectVacio("— Todos —", [], "descripcion");
  async function recargarSubestados() {
    const subs = await Api.subestados(selTipoOrden.value || null, selEstado.value || null);
    reemplazarOpciones(selSubestado, "— Todos —", subs, "descripcion");
  }
  selEstado.addEventListener("change", recargarSubestados);
  selTipoOrden.addEventListener("change", recargarSubestados);

  const selCategoriaEquipo = selectVacio("— Todos —", categoriasEquipo, "nombre");
  const selMarca = selectVacio("— Todas —", marcas, "nombre");
  const selModelo = selectVacio("— Todos —", [], "nombre");
  async function recargarMarcas() {
    const lista = await Api.marcas(selCategoriaEquipo.value || null);
    reemplazarOpciones(selMarca, "— Todas —", lista, "nombre");
  }
  async function recargarModelos() {
    if (!selMarca.value) { reemplazarOpciones(selModelo, "— Todos —", [], "nombre"); return; }
    const lista = await Api.modelos(selMarca.value, selCategoriaEquipo.value || null);
    reemplazarOpciones(selModelo, "— Todos —", lista, "nombre");
  }
  selCategoriaEquipo.addEventListener("change", async () => { await recargarMarcas(); await recargarModelos(); });
  selMarca.addEventListener("change", recargarModelos);

  const selAsignado = selectVacio("— Todos —", empleados, (e) => e.nombre + " " + e.apellido);
  const selUbicacion = selectVacio("— Todas —", ubicaciones, "nombre");
  const selMoneda = selectVacio("— Todas —", monedas, "nombre");
  const selTecnico = selectVacio("— Todos —", empleados, (e) => e.nombre + " " + e.apellido);

  const chkFechaIngreso = el("input", { type: "checkbox" }, []);
  const inputFechaIngresoDesde = el("input", { type: "date", disabled: true }, []);
  const inputFechaIngresoHasta = el("input", { type: "date", disabled: true }, []);
  chkFechaIngreso.addEventListener("change", () => {
    inputFechaIngresoDesde.disabled = inputFechaIngresoHasta.disabled = !chkFechaIngreso.checked;
  });

  const chkFechaFin = el("input", { type: "checkbox" }, []);
  const inputFechaFinDesde = el("input", { type: "date", disabled: true }, []);
  const inputFechaFinHasta = el("input", { type: "date", disabled: true }, []);
  chkFechaFin.addEventListener("change", () => {
    inputFechaFinDesde.disabled = inputFechaFinHasta.disabled = !chkFechaFin.checked;
  });

  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("N° Orden", inputNumeroOrden),
    labeled("Tipo Orden", selTipoOrden),
    labeled("Cliente", el("div", { class: "autocomplete" }, [inputCliente, clienteResults])),
  ]));
  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Depto", selDepto),
    labeled("Localidad", selLocalidad),
    labeled("Asignado", selAsignado),
  ]));
  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Estado", selEstado),
    labeled("Sub-Estado", selSubestado),
    labeled("Ubicacion", selUbicacion),
  ]));
  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Tipo", selCategoriaEquipo),
    labeled("Marca", selMarca),
    labeled("Modelo", selModelo),
  ]));
  card.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Moneda", selMoneda),
    labeled("Tecnico que intervino", selTecnico),
    el("div", {}, []),
  ]));
  card.appendChild(el("div", { class: "grid-2 field" }, [
    el("div", {}, [
      toggleSwitch(chkFechaIngreso, "Fecha Ingreso"),
      el("div", { class: "grid-2", style: "margin-top:6px" }, [
        labeled("Desde", inputFechaIngresoDesde),
        labeled("Hasta", inputFechaIngresoHasta),
      ]),
    ]),
    el("div", {}, [
      toggleSwitch(chkFechaFin, "Fecha Finalizacion"),
      el("div", { class: "grid-2", style: "margin-top:6px" }, [
        labeled("Desde", inputFechaFinDesde),
        labeled("Hasta", inputFechaFinHasta),
      ]),
    ]),
  ]));

  // --- Tipo de reporte y opciones ---
  const REPORTES = [
    { key: "ordenes", label: "1 - Listado de Ordenes" },
    { key: "ordenes_con_tareas", label: "2 - Listado de Ordenes con Tareas" },
    { key: "tareas", label: "3 - Listado de Tareas" },
    { key: "pendientes_prioridad", label: "4 - Pendientes x Prioridad" },
    { key: "etiquetas", label: "5 - Etiquetas" },
  ];
  const selReporte = el("select", {}, REPORTES.map((r) => el("option", { value: r.key }, [r.label])));

  const chkPrecio1 = el("input", { type: "checkbox" }, []);
  const chkFechaFinCol = el("input", { type: "checkbox" }, []);
  const selOrdenPor = el("select", {}, [
    el("option", { value: "numero" }, ["Numero"]),
    el("option", { value: "fecha" }, ["Fecha de ingreso"]),
    el("option", { value: "cliente" }, ["Cliente"]),
  ]);

  card.appendChild(el("div", { class: "field", style: "margin-top:8px" }, [
    el("label", {}, ["Reporte"]),
    selReporte,
  ]));
  card.appendChild(el("div", { class: "grid-3 field" }, [
    toggleSwitch(chkPrecio1, "Incluir Precio 1", "margin-top:20px"),
    toggleSwitch(chkFechaFinCol, "Incluir Fecha Fin", "margin-top:20px"),
    labeled("Orden", selOrdenPor),
  ]));

  const resultadoInfo = el("p", { class: "field-hint" }, [""]);
  const btnGenerar = el("button", { class: "primary", onclick: generar }, ["Generar"]);
  const btnPDF = el("button", { disabled: true, onclick: () => exportarReportePDF() }, ["Exportar PDF"]);
  const btnExcel = el("button", { disabled: true, onclick: () => exportarReporteExcel() }, ["Exportar Excel"]);
  card.appendChild(el("div", { style: "display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:8px" }, [
    resultadoInfo, btnGenerar, btnPDF, btnExcel,
  ]));

  const resultadosWrap = el("div", { class: "table-wrap", style: "margin-top:16px" }, []);
  page.appendChild(resultadosWrap);

  function labeled(text, control) {
    return el("div", {}, [el("label", {}, [text]), control]);
  }
  function selectVacio(placeholder, items, key) {
    const sel = el("select", {}, [el("option", { value: "" }, [placeholder])]);
    for (const item of items) {
      const label = typeof key === "function" ? key(item) : item[key];
      sel.appendChild(el("option", { value: item.id }, [label]));
    }
    return sel;
  }
  function reemplazarOpciones(sel, placeholder, items, key) {
    sel.innerHTML = "";
    sel.appendChild(el("option", { value: "" }, [placeholder]));
    for (const item of items) {
      const label = typeof key === "function" ? key(item) : item[key];
      sel.appendChild(el("option", { value: item.id }, [label]));
    }
  }

  // --- Armado de filtros / condicion ---
  function textoOpcionElegida(sel) {
    return sel.selectedIndex > 0 ? sel.options[sel.selectedIndex].textContent : null;
  }

  function armarFiltros() {
    const f = {};
    if (inputNumeroOrden.value) f.numero_orden = inputNumeroOrden.value;
    if (selTipoOrden.value) f.tipo_orden_id = selTipoOrden.value;
    if (clienteId) f.cliente_id = clienteId;
    if (selDepto.value) f.departamento = selDepto.value;
    if (selLocalidad.value) f.localidad_id = selLocalidad.value;
    if (selEstado.value) f.estado_id = selEstado.value;
    if (selSubestado.value) f.subestado_id = selSubestado.value;
    if (selCategoriaEquipo.value) f.categoria_equipo_id = selCategoriaEquipo.value;
    if (selMarca.value) f.marca_id = selMarca.value;
    if (selModelo.value) f.modelo_id = selModelo.value;
    if (selAsignado.value) f.asignado_id = selAsignado.value;
    if (selUbicacion.value) f.ubicacion_id = selUbicacion.value;
    if (selMoneda.value) f.moneda_id = selMoneda.value;
    if (selTecnico.value) f.tecnico_id = selTecnico.value;
    if (chkFechaIngreso.checked) {
      if (inputFechaIngresoDesde.value) f.fecha_ingreso_desde = inputFechaIngresoDesde.value;
      if (inputFechaIngresoHasta.value) f.fecha_ingreso_hasta = inputFechaIngresoHasta.value;
    }
    if (chkFechaFin.checked) {
      if (inputFechaFinDesde.value) f.fecha_fin_desde = inputFechaFinDesde.value;
      if (inputFechaFinHasta.value) f.fecha_fin_hasta = inputFechaFinHasta.value;
    }
    return f;
  }

  function armarCondicion() {
    const lineas = [];
    if (inputNumeroOrden.value) lineas.push("N° Orden: " + inputNumeroOrden.value);
    if (selTipoOrden.value) lineas.push("Tipo Orden: " + textoOpcionElegida(selTipoOrden));
    if (clienteId) lineas.push("Cliente: " + inputCliente.value);
    if (selDepto.value) lineas.push("Depto: " + selDepto.value);
    if (selLocalidad.value) lineas.push("Localidad: " + textoOpcionElegida(selLocalidad));
    if (selEstado.value) lineas.push("Estado: " + textoOpcionElegida(selEstado));
    if (selSubestado.value) {
      const tipoTxt = selTipoOrden.value ? " (" + textoOpcionElegida(selTipoOrden).toLowerCase() + ")" : "";
      lineas.push("Sub-Estado: " + textoOpcionElegida(selSubestado) + tipoTxt);
    }
    if (selCategoriaEquipo.value) lineas.push("Tipo: " + textoOpcionElegida(selCategoriaEquipo));
    if (selMarca.value) lineas.push("Marca: " + textoOpcionElegida(selMarca));
    if (selModelo.value) lineas.push("Modelo: " + textoOpcionElegida(selModelo));
    if (selAsignado.value) lineas.push("Asignado: " + textoOpcionElegida(selAsignado));
    if (selUbicacion.value) lineas.push("Ubicacion: " + textoOpcionElegida(selUbicacion));
    if (selMoneda.value) lineas.push("Moneda: " + textoOpcionElegida(selMoneda));
    if (selTecnico.value) lineas.push("Tecnico que intervino: " + textoOpcionElegida(selTecnico));
    lineas.push("->[" + selOrdenPor.options[selOrdenPor.selectedIndex].textContent + "]");
    return lineas;
  }

  async function generar() {
    btnGenerar.disabled = true;
    btnGenerar.textContent = "Generando...";
    resultadosWrap.innerHTML = "";
    resultadosWrap.appendChild(el("div", { class: "empty-state" }, ["Generando reporte..."]));

    try {
      const reporteKey = selReporte.value;
      const filtros = armarFiltros();
      let ordenPor = selOrdenPor.value;

      if (reporteKey === "pendientes_prioridad") {
        if (!filtros.estado_id) {
          const pendiente = estados.find((e) => !e.es_finalizado);
          if (pendiente) filtros.estado_id = pendiente.id;
        }
        ordenPor = "prioridad";
      }
      if (ordenPor && ordenPor !== "numero") filtros.orden_por = ordenPor;

      let filas, tipo;
      if (reporteKey === "tareas") {
        filas = await Api.reportesTareas(filtros);
        tipo = "tareas";
      } else if (reporteKey === "ordenes_con_tareas") {
        filas = await Api.reportesOrdenes({ ...filtros, con_tareas: "1" });
        tipo = "ordenes_con_tareas";
      } else if (reporteKey === "etiquetas") {
        filas = await Api.reportesOrdenes(filtros);
        tipo = "etiquetas";
      } else {
        filas = await Api.reportesOrdenes(filtros);
        tipo = "ordenes";
      }

      reportesResultado = {
        tipo,
        filas: filas || [],
        condicion: armarCondicion(),
        desde: chkFechaIngreso.checked ? inputFechaIngresoDesde.value : null,
        hasta: chkFechaIngreso.checked ? inputFechaIngresoHasta.value : null,
        incluirPrecio1: chkPrecio1.checked,
        incluirFechaFin: chkFechaFinCol.checked,
      };

      renderResultados(resultadosWrap, reportesResultado);
      resultadoInfo.textContent = reportesResultado.filas.length + " resultado(s)";
      btnPDF.disabled = btnExcel.disabled = reportesResultado.filas.length === 0;
    } catch (err) {
      resultadosWrap.innerHTML = "";
      showError(resultadosWrap, err.message);
    } finally {
      btnGenerar.disabled = false;
      btnGenerar.textContent = "Generar";
    }
  }
}

// --- Render de resultados en pantalla, segun tipo de reporte ---

function renderResultados(container, resultado) {
  container.innerHTML = "";
  if (resultado.filas.length === 0) {
    container.appendChild(el("div", { class: "empty-state" }, ["No hay resultados para estos filtros."]));
    return;
  }

  if (resultado.tipo === "tareas") {
    const table = el("table", {}, [
      el("tr", {}, [
        el("th", {}, ["Fecha"]), el("th", {}, ["N° Orden"]), el("th", {}, ["Cliente"]),
        el("th", {}, ["Producto"]), el("th", {}, ["Tecnico"]), el("th", {}, ["Sub-Estado"]), el("th", {}, ["Detalle"]),
      ]),
    ]);
    for (const t of resultado.filas) {
      table.appendChild(el("tr", { class: "clickable", onclick: () => (location.hash = "#/ordenes/" + t.orden_id) }, [
        el("td", {}, [fmtFecha(t.fecha)]),
        el("td", {}, [String(t.orden_id)]),
        el("td", {}, [t.cliente_nombre || "—"]),
        el("td", {}, [[t.marca_nombre, t.modelo_nombre].filter(Boolean).join(" ") || "—"]),
        el("td", {}, [t.tecnico || "—"]),
        el("td", {}, [t.subestado || "—"]),
        el("td", {}, [t.detalles || el("span", { class: "muted" }, ["—"])]),
      ]));
    }
    container.appendChild(table);
    return;
  }

  // ordenes / ordenes_con_tareas / pendientes_prioridad comparten la
  // misma grilla base; "con tareas" agrega una fila de detalle abajo
  // de cada orden con sus avances.
  const headers = [el("th", {}, ["N°"]), el("th", {}, ["Motivo"]), el("th", {}, ["Producto"]), el("th", {}, ["Cliente"]), el("th", {}, ["Fecha"]), el("th", {}, ["Fec. Est."])];
  if (resultado.incluirFechaFin) headers.push(el("th", {}, ["Fecha Fin"]));
  if (resultado.incluirPrecio1) headers.push(el("th", {}, ["Precio 1"]));
  headers.push(el("th", {}, ["Precio 2"]), el("th", {}, ["Asignado"]));

  const table = el("table", {}, [el("tr", {}, headers)]);
  for (const o of resultado.filas) {
    const equipo = [o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "—";
    const celdas = [
      el("td", {}, [String(o.id)]),
      el("td", {}, [o.tipo_orden_nombre || "—"]),
      el("td", {}, [equipo]),
      el("td", {}, [o.cliente_nombre || "—"]),
      el("td", {}, [fmtSoloFecha(o.fecha_ingreso)]),
      el("td", {}, [fmtSoloFecha(o.fecha_estimada)]),
    ];
    if (resultado.incluirFechaFin) celdas.push(el("td", {}, [o.fecha_finalizacion ? fmtSoloFecha(o.fecha_finalizacion) : "—"]));
    if (resultado.incluirPrecio1) celdas.push(el("td", {}, [precioTextoReporte(o.precio1, o.moneda_simbolo)]));
    celdas.push(el("td", {}, [precioTextoReporte(o.precio2, o.moneda_simbolo)]));
    celdas.push(el("td", {}, [o.empleado_asignado || "—"]));

    table.appendChild(el("tr", { class: "clickable", onclick: () => (location.hash = "#/ordenes/" + o.id) }, celdas));

    if (resultado.tipo === "ordenes_con_tareas" && o.tareas && o.tareas.length > 0) {
      const detalle = el("table", { style: "margin:4px 0 4px 24px;width:calc(100% - 24px);font-size:12px" }, [
        el("tr", {}, [el("th", {}, ["Fecha"]), el("th", {}, ["Tecnico"]), el("th", {}, ["Sub-Estado"]), el("th", {}, ["Detalle"])]),
        ...o.tareas.map((t) => el("tr", {}, [
          el("td", {}, [fmtFecha(t.fecha)]),
          el("td", {}, [t.tecnico || "—"]),
          el("td", {}, [t.subestado || "—"]),
          el("td", {}, [t.detalles || "—"]),
        ])),
      ]);
      const fila = el("tr", {}, [el("td", { colspan: String(celdas.length) }, [detalle])]);
      table.appendChild(fila);
    }
  }
  container.appendChild(table);
}

function precioTextoReporte(valor, simbolo) {
  if (valor == null) return "—";
  return (simbolo || "$") + " " + Number(valor).toLocaleString("es-UY", { maximumFractionDigits: 0 });
}

// --- Exportar (reutiliza descargarArchivo/csvEscape de listado.js y
// reporteEncabezadoNetson/mostrarReporteImprimible de seguimiento.js) ---

const REPORTE_TITULOS = {
  ordenes: "Listado de Ordenes",
  ordenes_con_tareas: "Listado de Ordenes con Tareas",
  tareas: "Listado de Tareas",
  etiquetas: "Etiquetas",
};

// Formato corto DD/MM/AA usado en las etiquetas (igual al de referencia).
function fmtFechaCorta(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yy = String(d.getFullYear()).slice(-2);
  return dd + "/" + mm + "/" + yy;
}

function exportarReporteExcel() {
  const r = reportesResultado;
  if (!r || r.filas.length === 0) return;

  let headers, filas;
  if (r.tipo === "etiquetas") {
    headers = ["N° Orden", "Cliente", "N° Serie", "Fecha"];
    filas = r.filas.map((o) => ["OR" + o.id, o.cliente_nombre || "", o.numero_serie || "", fmtFechaCorta(o.fecha_ingreso)]);
  } else if (r.tipo === "tareas") {
    headers = ["Fecha", "N° Orden", "Cliente", "Producto", "Tecnico", "Sub-Estado", "Detalle"];
    filas = r.filas.map((t) => [
      fmtFecha(t.fecha), t.orden_id, t.cliente_nombre || "",
      [t.marca_nombre, t.modelo_nombre].filter(Boolean).join(" "),
      t.tecnico || "", t.subestado || "", t.detalles || "",
    ]);
  } else {
    headers = ["N°", "Motivo", "Producto", "Cliente", "Fecha", "Fec. Est."];
    if (r.incluirFechaFin) headers.push("Fecha Fin");
    if (r.incluirPrecio1) headers.push("Precio 1");
    headers.push("Precio 2", "Asignado");

    filas = r.filas.map((o) => {
      const fila = [
        o.id, o.tipo_orden_nombre || "",
        [o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "",
        o.cliente_nombre || "", fmtSoloFecha(o.fecha_ingreso), fmtSoloFecha(o.fecha_estimada),
      ];
      if (r.incluirFechaFin) fila.push(o.fecha_finalizacion ? fmtSoloFecha(o.fecha_finalizacion) : "");
      if (r.incluirPrecio1) fila.push(o.precio1 ?? "");
      fila.push(o.precio2 ?? "", o.empleado_asignado || "");
      return fila;
    });
  }

  const encabezado = [[REPORTE_TITULOS[r.tipo]], ...r.condicion.map((c) => [c]), []];
  const csv = [...encabezado, headers, ...filas].map((fila) => fila.map(csvEscape).join(";")).join("\r\n");
  const BOM = String.fromCharCode(0xfeff);
  descargarArchivo("reporte-" + r.tipo + ".csv", BOM + csv, "text/csv;charset=utf-8;");
}

// Caja "Desde/Hasta + Condicion" que va en el lugar del encabezado
// Netson en todos los impresos de esta pantalla. Se llama una vez por
// pagina (un Node no se puede reusar en dos lugares del DOM a la vez).
function construirCondicionMeta(r) {
  return el("div", {}, [
    r.desde || r.hasta ? el("div", {}, ["Desde: " + (r.desde ? fmtSoloFecha(r.desde) : "—") + "   Hasta: " + (r.hasta ? fmtSoloFecha(r.hasta) : "—")]) : null,
    el("div", { style: "margin-top:6px;text-align:left" }, [
      el("b", {}, ["Condicion:"]),
      el("div", { class: "reporte-caja", style: "padding:8px 10px;font-size:11px" }, r.condicion.map((c) => el("div", {}, [c]))),
    ]),
  ]);
}

// Adapta una fila de /reportes/ordenes (con sus tareas anidadas) a la
// forma que espera construirPaginaOrdenConAvances (misma funcion que
// arma el PDF de una sola orden desde la pantalla de avance).
function datosOrdenParaPagina(o) {
  return {
    cliente: o.cliente_nombre || "—",
    direccion: o.cliente_direccion || "",
    telefono: o.cliente_telefono || "",
    tipo: o.categoria_equipo_nombre || "—",
    marca: o.marca_nombre || "—",
    modelo: o.modelo_nombre || "—",
    numeroSerie: o.numero_serie || "—",
    recibidoPor: o.empleado_recibio_nombre || "—",
    fechaRecepcion: fmtSoloFecha(o.fecha_ingreso),
    problema: o.falla_reportada || "—",
    avances: (o.tareas || []).map((t) => ({ fecha: fmtFecha(t.fecha), tecnico: t.tecnico || "—", detalle: t.detalles || "—" })),
  };
}

function exportarReportePDF() {
  const r = reportesResultado;
  if (!r || r.filas.length === 0) return;

  // "Listado de Ordenes con Tareas": una pagina completa por orden,
  // igual al PDF de una sola orden de la pantalla de avance, con la
  // caja Desde/Hasta+Condicion repetida arriba de cada pagina.
  if (r.tipo === "ordenes_con_tareas") {
    const paginas = r.filas.map((o) =>
      construirPaginaOrdenConAvances(o.id, datosOrdenParaPagina(o), construirCondicionMeta(r))
    );
    mostrarReporteImprimible(el("div", {}, paginas));
    return;
  }

  // "Etiquetas": grilla de comprobantes chicos (5 por fila), pensada
  // para recortar, no lleva encabezado Netson ni caja de Condicion.
  if (r.tipo === "etiquetas") {
    const etiquetas = r.filas.map((o) => el("div", { class: "reporte-etiqueta-mini" }, [
      el("div", { class: "reporte-etiqueta-mini-orden" }, ["OR" + o.id]),
      el("div", { class: "reporte-etiqueta-mini-cliente" }, ["Cte.:" + (o.cliente_nombre || "—")]),
      el("div", { class: "reporte-etiqueta-mini-codigo" }, [o.numero_serie ? "*" + o.numero_serie + "*" : "**"]),
      el("div", { class: "reporte-etiqueta-mini-fecha" }, ["Fecha: " + fmtFechaCorta(o.fecha_ingreso)]),
    ]));
    mostrarReporteImprimible(el("div", { class: "reporte-etiquetas-grid" }, etiquetas));
    return;
  }

  const encabezado = el("div", { class: "reporte-header" }, [
    reporteEncabezadoNetson(false),
    el("div", { class: "reporte-meta" }, [construirCondicionMeta(r)]),
  ]);

  let tabla, totalesNode = null;
  if (r.tipo === "tareas") {
    tabla = el("table", { class: "reporte-tabla" }, [
      el("tr", {}, [el("th", {}, ["Fecha"]), el("th", {}, ["N°"]), el("th", {}, ["Cliente"]), el("th", {}, ["Producto"]), el("th", {}, ["Tecnico"]), el("th", {}, ["Sub-Estado"]), el("th", {}, ["Detalle"])]),
      ...r.filas.map((t) => el("tr", {}, [
        el("td", {}, [fmtFecha(t.fecha)]), el("td", {}, [String(t.orden_id)]), el("td", {}, [t.cliente_nombre || "—"]),
        el("td", {}, [[t.marca_nombre, t.modelo_nombre].filter(Boolean).join(" ") || "—"]),
        el("td", {}, [t.tecnico || "—"]), el("td", {}, [t.subestado || "—"]), el("td", {}, [t.detalles || "—"]),
      ])),
    ]);
  } else {
    const headers = [el("th", {}, ["N°"]), el("th", {}, ["Motivo"]), el("th", {}, ["Producto"]), el("th", {}, ["Cliente"]), el("th", {}, ["Fecha"]), el("th", {}, ["Fec. Est."])];
    if (r.incluirFechaFin) headers.push(el("th", {}, ["Fecha Fin"]));
    if (r.incluirPrecio1) headers.push(el("th", {}, ["Precio 1"]));
    headers.push(el("th", { class: "reporte-num" }, ["Precio 2"]), el("th", {}, ["Asignado"]));

    const filas = [];
    for (const o of r.filas) {
      const equipo = [o.marca_nombre, o.modelo_nombre].filter(Boolean).join(" ") || o.numero_serie || "—";
      const celdas = [
        el("td", {}, [String(o.id)]), el("td", {}, [o.tipo_orden_nombre || "—"]), el("td", {}, [equipo]),
        el("td", {}, [o.cliente_nombre || "—"]), el("td", {}, [fmtSoloFecha(o.fecha_ingreso)]), el("td", {}, [fmtSoloFecha(o.fecha_estimada)]),
      ];
      if (r.incluirFechaFin) celdas.push(el("td", {}, [o.fecha_finalizacion ? fmtSoloFecha(o.fecha_finalizacion) : "—"]));
      if (r.incluirPrecio1) celdas.push(el("td", { class: "reporte-num" }, [precioTextoReporte(o.precio1, o.moneda_simbolo)]));
      celdas.push(el("td", { class: "reporte-num" }, [precioTextoReporte(o.precio2, o.moneda_simbolo)]));
      celdas.push(el("td", {}, [o.empleado_asignado || "—"]));
      filas.push(el("tr", {}, celdas));
    }

    tabla = el("table", { class: "reporte-tabla" }, [el("tr", {}, headers), ...filas]);

    // Totales por moneda (solo tiene sentido en los reportes de ordenes).
    const totales = {};
    for (const o of r.filas) {
      const simb = o.moneda_simbolo || "$";
      totales[simb] = (totales[simb] || 0) + Number(o.precio2 || 0);
    }
    totalesNode = el("div", { style: "display:flex;justify-content:space-between;align-items:flex-end;margin-top:10px" }, [
      el("div", {}, [el("b", {}, ["Cantidad de Ordenes: "]), String(r.filas.length)]),
      el("table", { class: "reporte-caja" }, Object.entries(totales).map(([simb, tot]) => el("tr", {}, [
        el("td", {}, [el("b", {}, ["Total " + simb])]),
        el("td", { class: "reporte-num" }, [tot.toLocaleString("es-UY", { maximumFractionDigits: 0 })]),
      ]))),
    ]);
  }

  const reporte = el("div", {}, [
    encabezado,
    el("p", { class: "reporte-titulo" }, [REPORTE_TITULOS[r.tipo]]),
    tabla,
    totalesNode,
  ]);

  mostrarReporteImprimible(reporte);
}
