const app = document.getElementById("app");

const routes = {
  "#/login": renderLogin,
  "#/ordenes": renderListado,
  "#/ordenes/nueva": renderNuevaOrden,
  "#/clientes": renderClientes,
  "#/clientes/nuevo": () => renderClienteForm(null),
  "#/empleados": renderEmpleados,
  "#/empleados/nuevo": () => renderEmpleadoForm(null),
  "#/reportes": renderReportes,
};

function router() {
  const hash = location.hash || "#/ordenes";

  if (!Auth.isLoggedIn() && hash !== "#/login") {
    location.hash = "#/login";
    return;
  }
  if (Auth.isLoggedIn() && hash === "#/login") {
    location.hash = "#/ordenes";
    return;
  }

  app.innerHTML = "";

  const matchOrden = hash.match(/^#\/ordenes\/(\d+)$/);
  if (matchOrden) {
    renderSeguimiento(parseInt(matchOrden[1], 10));
    return;
  }
  const matchCliente = hash.match(/^#\/clientes\/(\d+)$/);
  if (matchCliente) {
    renderClienteForm(parseInt(matchCliente[1], 10));
    return;
  }
  const matchEmpleado = hash.match(/^#\/empleados\/(\d+)$/);
  if (matchEmpleado) {
    renderEmpleadoForm(parseInt(matchEmpleado[1], 10));
    return;
  }

  const view = routes[hash] || renderListado;
  view();
}

window.addEventListener("hashchange", router);
window.addEventListener("DOMContentLoaded", router);

const AREAS_MENU = [
  { prefix: "#/ordenes", href: "#/ordenes", label: "Ordenes de Taller" },
  { prefix: "#/clientes", href: "#/clientes", label: "Clientes" },
  { prefix: "#/empleados", href: "#/empleados", label: "Usuarios / Empleados" },
  { prefix: "#/reportes", href: "#/reportes", label: "Reportes" },
];

function renderTopbar(container) {
  const empleado = Auth.getEmpleado();
  const hash = location.hash || "#/ordenes";

  const nav = el("nav", { class: "topbar-nav" }, AREAS_MENU.map((a) =>
    el("a", {
      href: a.href,
      class: "topbar-nav-link" + (hash.startsWith(a.prefix) ? " active" : ""),
    }, [a.label])
  ));

  const bar = el("div", { class: "topbar" }, [
    el("div", { class: "flex-gap" }, [
      el("div", { class: "brand" }, ["Netson"]),
      nav,
    ]),
    el("div", { class: "user-info" }, [
      empleado ? `${empleado.nombre} ${empleado.apellido}` : "",
      el("button", {
        onclick: () => {
          Auth.clearSession();
          location.hash = "#/login";
        },
      }, ["Salir"]),
    ]),
  ]);
  container.appendChild(bar);
}

function renderLogin() {
  const wrap = el("div", { class: "login-screen" }, [
    el("div", { class: "card login-card" }, [
      el("p", { class: "card-title" }, ["Iniciar sesion"]),
      el("p", { class: "card-subtitle" }, ["Sistema de ordenes de taller"]),
      el("div", { class: "field" }, [
        el("label", {}, ["Usuario"]),
        el("input", { id: "login-user", autofocus: "true" }, []),
      ]),
      el("div", { class: "field", style: "margin-bottom:20px" }, [
        el("label", {}, ["Contrasenia"]),
        el("input", { id: "login-pass", type: "password" }, []),
      ]),
      el("button", { class: "primary", style: "width:100%", onclick: doLogin }, ["Ingresar"]),
    ]),
  ]);
  app.appendChild(wrap);

  document.getElementById("login-pass").addEventListener("keydown", (e) => {
    if (e.key === "Enter") doLogin();
  });
}

async function doLogin() {
  const login = document.getElementById("login-user").value.trim();
  const password = document.getElementById("login-pass").value;
  if (!login || !password) return;

  try {
    const resp = await Api.login(login, password);
    Auth.setSession(resp.token, {
      id: resp.employee_id,
      nombre: resp.nombre,
      apellido: resp.apellido,
    });
    location.hash = "#/ordenes";
  } catch (err) {
    showError(app, err.message);
  }
}
