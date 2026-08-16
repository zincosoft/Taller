function fmtFecha(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("es-UY") + " " + d.toLocaleTimeString("es-UY", { hour: "2-digit", minute: "2-digit" });
}

function fmtSoloFecha(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("es-UY");
}

// Clasifica un subestado en positivo/negativo/en curso para el color
// del badge. Se basa en palabras clave porque el set de subestados es
// configurable por tipo de orden (ver subestados.descripcion), no un
// enum fijo.
function claseBadgeSubestado(descripcion) {
  const d = (descripcion || "").toLowerCase();
  if (d.includes("rechaz") || d.includes("no reparable") || d.includes("sin soluci")) return "danger";
  if (d.includes("reparada") || d.includes("aceptad") || d.includes("cobrad")) return "success";
  return "warning";
}

function claseBadgeEstado(estadoNombre) {
  const e = (estadoNombre || "").toLowerCase();
  if (e.includes("termin")) return "success";
  return "warning";
}

function money(monedaSimbolo, valor) {
  const n = Number(valor || 0);
  return (monedaSimbolo || "$") + " " + n.toLocaleString("es-UY", { maximumFractionDigits: 0 });
}

const IVA = 1.22;

function precioFinal(precio2) {
  return Math.round(Number(precio2 || 0) * IVA);
}

function el(tag, attrs, children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (k === "html") node.innerHTML = v;
    else node.setAttribute(k, v);
  }
  for (const child of children || []) {
    if (child == null) continue;
    node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
  }
  return node;
}

// Envuelve un <input type="checkbox"> existente en el marcado del
// switch on/off (ver .toggle-switch en styles.css), con su texto
// agrupado al lado en una sola linea. Se le pasa el checkbox ya creado
// (con sus listeners) para no perder la referencia al elemento.
function toggleSwitch(inputCheckbox, labelText, style) {
  return el("label", { class: "toggle-switch", style: style || "" }, [
    inputCheckbox,
    el("span", { class: "toggle-track" }, [el("span", { class: "toggle-thumb" }, [])]),
    el("span", { class: "toggle-label" }, [labelText]),
  ]);
}

function showError(container, message) {
  const banner = el("div", { class: "error-banner" }, [message]);
  container.prepend(banner);
  setTimeout(() => banner.remove(), 6000);
}

// Modal generico de una sola instancia: abrirModal reemplaza cualquier
// modal previamente abierto, cerrarModal lo saca del DOM. Se usa, por
// ejemplo, para el alta rapida de cliente desde Nueva orden.
function abrirModal(contenido) {
  cerrarModal();
  const overlay = el("div", {
    id: "modal-overlay",
    class: "modal-overlay",
    onclick: (e) => { if (e.target.id === "modal-overlay") cerrarModal(); },
  }, [
    el("div", { class: "modal-card" }, [contenido]),
  ]);
  document.body.appendChild(overlay);
}

function cerrarModal() {
  const existing = document.getElementById("modal-overlay");
  if (existing) existing.remove();
}
