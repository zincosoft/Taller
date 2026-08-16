async function renderSeguimiento(ordenId) {
  renderTopbar(app);
  const page = el("div", { class: "page" }, [
    el("div", { class: "empty-state" }, ["Cargando orden..."]),
  ]);
  app.appendChild(page);

  let orden, tareas, estados, ubicaciones, monedas, empleados, tiposOrden, prioridades, subestadosTipo;
  try {
    [orden, tareas, estados, ubicaciones, monedas, empleados, tiposOrden, prioridades] = await Promise.all([
      Api.orden(ordenId), Api.tareasDeOrden(ordenId), Api.estados(),
      Api.ubicaciones(), Api.monedas(), Api.empleados(),
      Api.tiposOrden(), Api.prioridades(),
    ]);
    // Todos los sub-estados del tipo de orden (sin filtrar por estado):
    // hace falta la lista completa para poder mostrar el sub-estado
    // correcto de cada fila del historial, sin importar el estado
    // actualmente seleccionado en el combo.
    subestadosTipo = await Api.subestados(orden.tipo_orden_id);
  } catch (err) {
    page.innerHTML = "";
    showError(page, err.message);
    return;
  }

  const empleadoActual = Auth.getEmpleado();
  page.innerHTML = "";

  const estadoActual = estados.find((e) => e.id === orden.estado_id);
  page.appendChild(el("div", { class: "flex-between mb-16" }, [
    el("div", {}, [
      el("p", { style: "font-weight:500;font-size:16px;margin:0" }, [
        "Orden N° " + orden.id + " — " + (orden.cliente_ocasional_nombre || "Cliente #" + orden.cliente_id),
      ]),
      el("p", { style: "font-size:13px;color:var(--text-secondary);margin:2px 0 0" }, [
        (orden.numero_serie ? "Serie " + orden.numero_serie + " · " : "") + "ingreso " + fmtSoloFecha(orden.fecha_ingreso),
      ]),
    ]),
    el("span", { class: "badge " + claseBadgeEstado(estadoActual && estadoActual.nombre) }, [
      (estadoActual && estadoActual.nombre) || "—",
    ]),
    el("div", { class: "flex-gap" }, [
      el("button", { onclick: () => abrirModalVerOrden() }, ["Ver Orden"]),
      el("button", { onclick: () => exportarOrdenPDF(orden, tareas, empleados) }, ["Exportar PDF"]),
      el("button", { onclick: () => exportarOrdenExcel(orden, tareas, empleados) }, ["Exportar Excel"]),
      el("button", { onclick: () => (location.hash = "#/ordenes") }, ["← Volver al listado"]),
    ]),
  ]));

  // --- Ver Orden: modal de solo lectura con el detalle completo, igual
  // al formulario "Entrada de Datos" del sistema VB6 original. ---
  function abrirModalVerOrden() {
    const tipoOrden = tiposOrden.find((t) => t.id === orden.tipo_orden_id);
    const prioridad = prioridades.find((p) => p.id === orden.prioridad_id);
    const subestadoObj = subestadosTipo.find((s) => s.id === orden.subestado_id);
    // Igual que actualizarFechaEstimada() en nueva-orden.js: se calcula
    // desde HOY, no desde fecha_ingreso, para que una orden vieja que
    // sigue pendiente no muestre una fecha estimada del pasado.
    const fechaEstimada = prioridad ? sumarDias(new Date().toISOString(), prioridad.dias) : null;

    function filaDato(label, valor) {
      return el("div", { class: "detalle-fila" }, [el("b", {}, [label]), el("span", {}, [valor || "—"])]);
    }
    function seccionTexto(label, valor) {
      return el("div", { class: "field" }, [
        el("label", {}, [label]),
        el("p", { style: "white-space:pre-wrap;margin:0;font-size:13px" }, [valor || "—"]),
      ]);
    }

    const modal = el("div", { style: "min-width:320px" }, [
      el("div", { class: "flex-between mb-16" }, [
        el("div", {}, [
          el("p", { class: "muted", style: "font-size:12px;margin:0" }, ["N° Orden"]),
          el("p", { style: "font-size:20px;font-weight:700;margin:0" }, [String(orden.id)]),
        ]),
        el("span", { class: "badge " + claseBadgeEstado(estadoActual && estadoActual.nombre) }, [
          (estadoActual && estadoActual.nombre) || "—",
        ]),
      ]),
      el("div", { class: "grid-2" }, [
        el("div", {}, [
          filaDato("Motivo", tipoOrden && tipoOrden.nombre),
          filaDato("Cliente", (orden.cliente_id ? orden.cliente_id + " — " : "") + (orden.cliente_nombre || orden.cliente_ocasional_nombre)),
          filaDato("Recibido por", orden.empleado_recibio_nombre),
          filaDato("Fecha ingreso", fmtSoloFecha(orden.fecha_ingreso)),
          filaDato("Prioridad", prioridad && (prioridad.nombre + " - " + prioridad.dias + " dias")),
          filaDato("Fecha est.", fechaEstimada && fmtSoloFecha(fechaEstimada)),
          filaDato("N° Serie", orden.numero_serie),
          filaDato("Tipo", orden.categoria_equipo_nombre),
          filaDato("Marca", orden.marca_nombre),
          filaDato("Modelo", orden.modelo_nombre),
        ]),
        el("div", {}, [
          el("div", { style: "background:var(--surface-2);border-radius:var(--radius);padding:10px 12px;margin-bottom:12px" }, [
            filaDato("Sub-Estado", subestadoObj && subestadoObj.descripcion),
          ]),
          el("div", { style: "background:var(--surface-2);border-radius:var(--radius);padding:10px 12px" }, [
            filaDato("Direccion", orden.cliente_direccion),
            filaDato("Telefono", orden.cliente_telefono),
          ]),
        ]),
      ]),
      seccionTexto("Falla reportada", orden.falla_reportada),
      seccionTexto("Accesorios", orden.accesorios),
      seccionTexto("Estado del equipo", orden.estado_equipo_observ),
      el("div", { style: "display:flex;justify-content:flex-end;gap:8px;margin-top:8px" }, [
        el("button", { onclick: () => imprimirEtiquetaOrden(orden) }, ["Imprimir Etiqueta"]),
        el("button", { onclick: cerrarModal }, ["Cerrar"]),
      ]),
    ]);
    abrirModal(modal);
  }

  function sumarDias(fechaIso, dias) {
    const d = new Date(fechaIso);
    d.setDate(d.getDate() + dias);
    return d.toISOString();
  }

  const avanceCard = el("div", { class: "card" }, []);
  avanceCard.appendChild(el("p", { class: "card-title" }, ["Registrar avance"]));

  const selEstado = selectFrom(estados, "nombre");
  selEstado.value = orden.estado_id;

  // El combo de Sub-estado depende de Estado + Tipo de orden (tabla
  // subestados). Se filtra en el cliente sobre subestadosTipo (ya
  // acotado por tipo_orden_id) para no pegarle a la API en cada cambio.
  let subestadosActuales = [];
  const selSubestado = el("select", {}, []);

  function poblarSubestados() {
    const estadoId = parseInt(selEstado.value, 10);
    subestadosActuales = subestadosTipo.filter((s) => s.estado_id === estadoId);
    selSubestado.innerHTML = "";
    for (const s of subestadosActuales) selSubestado.appendChild(el("option", { value: s.id }, [s.descripcion]));
    const idxSub = subestadosActuales.findIndex((s) => s.id === orden.subestado_id);
    if (idxSub >= 0) selSubestado.selectedIndex = idxSub;
  }
  poblarSubestados();
  selEstado.addEventListener("change", poblarSubestados);

  const selUbicacion = selectFrom(ubicaciones, "nombre");
  const idxUbi = ubicaciones.findIndex((u) => u.id === orden.ubicacion_id);
  if (idxUbi >= 0) selUbicacion.selectedIndex = idxUbi;

  avanceCard.appendChild(el("div", { class: "grid-3 field" }, [
    labeled("Estado", selEstado),
    labeled("Sub-estado", selSubestado),
    labeled("Ubicacion", selUbicacion),
  ]));

  const selTecnico = selectFrom(empleados, (e) => e.nombre + " " + e.apellido);
  if (empleadoActual) {
    const idx = empleados.findIndex((e) => e.id === empleadoActual.id);
    if (idx >= 0) selTecnico.selectedIndex = idx;
  }
  avanceCard.appendChild(el("div", { class: "field" }, [el("label", {}, ["Tecnico"]), selTecnico]));

  const textDetalle = el("textarea", { rows: "2", placeholder: "Detalle del avance..." }, []);
  avanceCard.appendChild(el("div", { class: "field" }, [el("label", {}, ["Detalle"]), textDetalle]));

  const btnGuardarAvance = el("button", { class: "primary", onclick: guardarAvance }, ["Guardar avance"]);
  avanceCard.appendChild(el("div", { style: "display:flex;justify-content:flex-end" }, [btnGuardarAvance]));
  page.appendChild(avanceCard);

  const selMoneda = selectFrom(monedas, "simbolo");
  const idxMon = monedas.findIndex((m) => m.id === orden.moneda_id);
  if (idxMon >= 0) selMoneda.selectedIndex = idxMon;
  const inputPrecio1 = el("input", { type: "number", value: orden.precio1 || 0 }, []);
  const inputPrecio2 = el("input", { type: "number", value: orden.precio2 || 0 }, []);
  const precioFinalLabel = el("p", { style: "font-size:20px;font-weight:500;margin:0" }, [""]);

  function actualizarPrecioFinal() {
    const simbolo = monedas[selMoneda.selectedIndex] ? monedas[selMoneda.selectedIndex].simbolo : "$";
    precioFinalLabel.textContent = money(simbolo, precioFinal(inputPrecio2.value));
  }
  inputPrecio2.addEventListener("input", actualizarPrecioFinal);
  selMoneda.addEventListener("change", actualizarPrecioFinal);
  actualizarPrecioFinal();

  const preciosCard = el("div", { style: "background:var(--surface-2);border-radius:var(--radius);padding:16px" }, [
    el("div", { class: "grid-3" }, [
      labeled("Precio 1 (costo)", inputPrecio1),
      labeled("Precio 2 (cliente)", el("div", { class: "flex-gap" }, [selMoneda, inputPrecio2])),
      labeled("Precio final (+IVA 22%)", precioFinalLabel),
    ]),
  ]);
  page.appendChild(preciosCard);
  page.appendChild(el("div", { style: "height:24px" }, []));

  page.appendChild(el("p", { style: "font-weight:500;font-size:14px;margin:0 0 12px" }, ["Historial de avances"]));
  const historialWrap = el("div", { class: "table-wrap" }, []);
  page.appendChild(historialWrap);
  renderHistorial(historialWrap, tareas, empleados, subestadosTipo);

  function labeled(text, control) {
    return el("div", {}, [el("label", {}, [text]), control]);
  }

  function selectFrom(items, key) {
    const sel = el("select", {}, []);
    for (const item of items) {
      const label = typeof key === "function" ? key(item) : item[key];
      sel.appendChild(el("option", { value: item.id }, [label]));
    }
    return sel;
  }

  async function guardarAvance() {
    if (!textDetalle.value.trim() && !confirm("No escribiste un detalle. ¿Guardar igual?")) return;

    btnGuardarAvance.disabled = true;
    btnGuardarAvance.textContent = "Guardando...";

    try {
      const subestadoId = parseInt(subestadosActuales[selSubestado.selectedIndex].id, 10);
      const tecnicoId = parseInt(empleados[selTecnico.selectedIndex].id, 10);
      const ubicacionId = parseInt(ubicaciones[selUbicacion.selectedIndex].id, 10);

      await Api.crearTarea(ordenId, {
        tecnico_id: tecnicoId,
        subestado_id: subestadoId,
        ubicacion_id: ubicacionId,
        detalles: textDetalle.value.trim() || null,
      });

      location.reload();
    } catch (err) {
      showError(page, err.message);
      btnGuardarAvance.disabled = false;
      btnGuardarAvance.textContent = "Guardar avance";
    }
  }
}

// --- Exportar el detalle de la orden + historial de avances ---
// Reutiliza descargarArchivo/csvEscape definidos en listado.js (mismo
// documento, se cargan antes en index.html).

function ordenReporteDatos(orden, tareas, empleados) {
  const tecnicoNombre = (id) => {
    const e = empleados.find((e) => e.id === id);
    return e ? e.nombre + " " + e.apellido : "—";
  };
  const avances = [...tareas].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
  return {
    cliente: orden.cliente_nombre || orden.cliente_ocasional_nombre || "—",
    direccion: orden.cliente_direccion || "",
    telefono: orden.cliente_telefono || "",
    tipo: orden.categoria_equipo_nombre || "—",
    marca: orden.marca_nombre || "—",
    modelo: orden.modelo_nombre || "—",
    numeroSerie: orden.numero_serie || "—",
    recibidoPor: orden.empleado_recibio_nombre || "—",
    fechaRecepcion: fmtSoloFecha(orden.fecha_ingreso),
    problema: orden.falla_reportada || "—",
    avances: avances.map((t) => ({
      fecha: fmtFecha(t.fecha),
      tecnico: tecnicoNombre(t.tecnico_id),
      detalle: t.detalles || "—",
    })),
  };
}

function exportarOrdenExcel(orden, tareas, empleados) {
  const d = ordenReporteDatos(orden, tareas, empleados);
  const encabezado = [
    ["N° Orden", orden.id],
    ["Cliente", d.cliente],
    ["Direccion", d.direccion],
    ["Telefono", d.telefono],
    ["Tipo", d.tipo],
    ["Marca", d.marca],
    ["Modelo", d.modelo],
    ["N° Serie", d.numeroSerie],
    ["Recibido por", d.recibidoPor],
    ["Fecha de recepcion", d.fechaRecepcion],
    ["Problema reportado", d.problema],
    [],
    ["Fecha", "Tecnico", "Detalle"],
  ];
  const filas = d.avances.map((a) => [a.fecha, a.tecnico, a.detalle]);
  const csv = [...encabezado, ...filas].map((fila) => fila.map(csvEscape).join(";")).join("\r\n");
  const BOM = String.fromCharCode(0xfeff);
  descargarArchivo("orden-" + orden.id + ".csv", BOM + csv, "text/csv;charset=utf-8;");
}

// Encabezado comun a todos los impresos de Netson: logo + datos de la
// empresa. meta=true agrega la fecha del dia arriba a la derecha;
// tambien se le puede pasar un Node (ej. la caja Desde/Hasta+Condicion
// de la pantalla de Reportes) para usar ese lugar con otra cosa;
// meta=false/undefined no muestra nada ahi (la etiqueta no lleva).
function reporteEncabezadoNetson(meta) {
  const marca = el("div", { class: "reporte-marca" }, [
    el("div", { class: "reporte-marca-nombre" }, ["NETSON"]),
    el("div", { class: "reporte-marca-tagline" }, ["Printers & Computers"]),
  ]);
  let metaNode = null;
  if (meta === true) {
    metaNode = el("div", {}, [new Date().toLocaleDateString("es-UY", { day: "2-digit", month: "long", year: "numeric" })]);
  } else if (meta) {
    metaNode = meta;
  }
  const header = metaNode
    ? el("div", { class: "reporte-header" }, [marca, el("div", { class: "reporte-meta" }, [metaNode])])
    : marca;
  return el("div", {}, [
    header,
    el("div", { class: "reporte-empresa-datos" }, [
      el("div", {}, ["Hocuart 2180"]),
      el("div", {}, ["Tel / Fax: 4097449 - Cel: 092 667 324"]),
      el("div", {}, ["service@impresoras.com.uy - www.impresoras.com.uy"]),
      el("div", {}, ["Montevideo Uruguay"]),
    ]),
  ]);
}

function mostrarReporteImprimible(contenido) {
  const anterior = document.getElementById("reporte-imprimir");
  if (anterior) anterior.remove();
  contenido.id = "reporte-imprimir";
  document.body.appendChild(contenido);
  window.print();
}

// Pagina de "orden completa con su historial de avances": la usa tanto
// el boton Exportar PDF de la pantalla de avance (una sola orden) como
// el reporte "Listado de Ordenes con Tareas" (una pagina por orden que
// cumple los filtros). metaExtra es lo que va en reporteEncabezadoNetson.
function construirPaginaOrdenConAvances(ordenId, d, metaExtra) {
  const filasAvances = d.avances.map((a) => el("tr", {}, [
    el("td", {}, [a.fecha]),
    el("td", {}, [a.tecnico]),
    el("td", {}, [a.detalle]),
  ]));

  return el("div", { class: "reporte-pagina" }, [
    reporteEncabezadoNetson(metaExtra),

    el("div", { class: "reporte-orden-header" }, [
      el("div", {}, [
        el("div", { class: "reporte-orden-num" }, ["N° Orden ", el("span", {}, [String(ordenId)])]),
        el("table", { class: "reporte-caja" }, [
          el("tr", {}, [el("td", {}, [el("b", {}, ["Tipo"])]), el("td", {}, [d.tipo])]),
          el("tr", {}, [el("td", {}, [el("b", {}, ["Marca"])]), el("td", {}, [d.marca])]),
          el("tr", {}, [el("td", {}, [el("b", {}, ["Modelo"])]), el("td", {}, [d.modelo])]),
          el("tr", {}, [el("td", {}, [el("b", {}, ["N° Serie"])]), el("td", {}, [d.numeroSerie])]),
        ]),
      ]),
      el("div", { class: "reporte-caja reporte-caja-cliente" }, [
        el("div", { class: "reporte-cliente-nombre" }, [d.cliente]),
        d.direccion ? el("div", {}, ["Direccion: " + d.direccion]) : null,
        d.telefono ? el("div", {}, ["Telefono: " + d.telefono]) : null,
        el("div", { style: "margin-top:6px" }, ["Recibido por: " + d.recibidoPor + "  ·  Fecha de recepcion: " + d.fechaRecepcion]),
      ]),
    ]),

    el("div", { class: "reporte-problema" }, [
      el("b", {}, ["Problema reportado: "]), d.problema,
    ]),

    el("p", { style: "font-weight:600;margin:12px 0 6px" }, ["Historial de avances"]),
    el("table", { class: "reporte-tabla" }, [
      el("tr", {}, [el("th", {}, ["Fecha"]), el("th", {}, ["Tecnico"]), el("th", {}, ["Detalle"])]),
      ...filasAvances,
    ]),
  ]);
}

function exportarOrdenPDF(orden, tareas, empleados) {
  const d = ordenReporteDatos(orden, tareas, empleados);
  mostrarReporteImprimible(construirPaginaOrdenConAvances(orden.id, d, true));
}

// CONDICIONES GENERALES fijas de la etiqueta de ingreso -- son texto
// legal de la empresa, no datos de la orden, asi que van hardcodeadas.
const ETIQUETA_CONDICIONES = [
  "La empresa no se responsabiliza por la perdida total o parcial contenida en el disco duro.",
  "Las reparaciones tienen una garantia de 90 dias a partir de la fecha de entrega, la misma cubre solamente la reparación efectuada y caduca solamente si hubo mal uso o intervención de personal técnico ajeno a la empresa.",
  "En caso de no aceptar el presupuesto no se garantiza la devolución del equipo en las mismas condiciones en que fue entregado, no aceptando reclamos bajo ningún concepto.",
  "El cliente tiene un plazo máximo de 3 meses para retirar el equipo luego de ser notificado, de no hacerlo puede que el equipo se haya movido de depósito o desechado.",
  "Estoy de acuerdo con lo expresado en este documento por lo que firmo a continuación.",
];

// Etiqueta de ingreso: el comprobante angosto que se le entrega al
// cliente al dejar el equipo (equivalente al ticket de Netson VB6).
function imprimirEtiquetaOrden(orden) {
  const cliente = orden.cliente_nombre || orden.cliente_ocasional_nombre || "—";

  function filaCaja(label, valor) {
    return el("tr", {}, [el("td", {}, [el("b", {}, [label])]), el("td", {}, [valor || "—"])]);
  }
  function campoLibre(label, valor) {
    return el("p", { style: "margin:6px 0;font-size:12px" }, [el("b", {}, [label + " "]), valor || ""]);
  }

  const etiqueta = el("div", { class: "reporte-etiqueta" }, [
    reporteEncabezadoNetson(false),
    el("hr", { class: "reporte-etiqueta-linea" }, []),

    el("div", { class: "reporte-etiqueta-numero" }, [
      el("span", {}, ["N° Orden:"]),
      el("span", { class: "reporte-etiqueta-numero-valor" }, [String(orden.id)]),
    ]),
    el("p", { style: "margin:4px 0;font-size:12px" }, [
      el("b", {}, ["Recibido por : "]), orden.empleado_recibio_nombre || "—",
    ]),
    el("p", { style: "margin:4px 0 12px;font-size:12px" }, [
      el("b", {}, ["Fecha de recepción : "]), fmtSoloFecha(orden.fecha_ingreso),
    ]),

    el("table", { class: "reporte-caja", style: "width:100%" }, [
      filaCaja("Tipo", orden.categoria_equipo_nombre),
      filaCaja("Marca", orden.marca_nombre),
      filaCaja("Modelo", orden.modelo_nombre),
      filaCaja("N° Serie", orden.numero_serie),
    ]),

    el("p", { style: "font-weight:600;margin:12px 0 4px;font-size:12px" }, ["Problema Reportado :"]),
    el("div", { class: "reporte-problema", style: "min-height:50px" }, [orden.falla_reportada || ""]),

    campoLibre("Accesorios:", orden.accesorios),
    campoLibre("Obs.:", orden.estado_equipo_observ),

    el("table", { class: "reporte-caja reporte-caja-cliente", style: "width:100%;margin-top:10px" }, [
      el("tr", {}, [el("td", { colspan: "2" }, [el("b", { class: "reporte-cliente-nombre" }, ["Cliente " + cliente])])]),
      filaCaja("Direccion", orden.cliente_direccion),
      filaCaja("Telefono", orden.cliente_telefono),
    ]),

    el("p", { class: "reporte-condiciones-titulo" }, ["CONDICIONES GENERALES IMPORTANTES A SABER"]),
    el("ol", { class: "reporte-condiciones" }, ETIQUETA_CONDICIONES.map((c) => el("li", {}, [c]))),

    el("div", { class: "reporte-firma" }, [
      el("div", { class: "reporte-firma-linea" }, []),
      el("div", { class: "reporte-firma-nombre" }, [cliente]),
    ]),

    el("div", { class: "reporte-etiqueta-codigo" }, ["*" + orden.id + "*"]),
  ]);

  mostrarReporteImprimible(etiqueta);
}

function renderHistorial(container, tareas, empleados, subestados) {
  if (!tareas || tareas.length === 0) {
    container.appendChild(el("div", { class: "empty-state" }, ["Todavia no hay avances registrados."]));
    return;
  }

  const table = el("table", {}, [
    el("tr", {}, [
      el("th", {}, ["Fecha"]),
      el("th", {}, ["Tecnico"]),
      el("th", {}, ["Detalle"]),
      el("th", {}, ["Sub-estado"]),
    ]),
  ]);

  const ordenadas = [...tareas].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  for (const t of ordenadas) {
    const tecnico = empleados.find((e) => e.id === t.tecnico_id);
    const sub = subestados.find((s) => s.id === t.subestado_id);
    table.appendChild(el("tr", {}, [
      el("td", { class: "muted" }, [fmtFecha(t.fecha)]),
      el("td", {}, [tecnico ? tecnico.nombre : "—"]),
      el("td", {}, [t.detalles || el("span", { class: "muted" }, ["—"])]),
      el("td", {}, [
        el("span", { class: "badge " + claseBadgeSubestado(sub && sub.descripcion) }, [
          (sub && sub.descripcion) || "—",
        ]),
      ]),
    ]));
  }
  container.appendChild(table);
}
