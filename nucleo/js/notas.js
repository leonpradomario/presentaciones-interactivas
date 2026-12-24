// Panel de comentarios sobre la presentación; se guarda en presentaciones/<slug>/notas.json.
import { el } from "./util.js";

export function crearNotas({ slug, alCambiarAncho }) {
  const url = "../api/notas?p=" + encodeURIComponent(slug);
  const panel = el("aside", "notas");
  panel.hidden = true;
  panel.setAttribute("aria-label", "Comentarios");

  const cerrarBoton = el("button", "cerrar", "Cerrar");
  cerrarBoton.type = "button";
  const titulo = el("h2", "", "Comentarios");
  const campo = (etiqueta) => {
    const l = el("label"), t = el("textarea"), s = el("span", "", etiqueta);
    t.maxLength = 4000;
    t.disabled = true;
    l.append(s, t);
    return { l, t, s };
  };
  const propia = campo("Sobre esta lámina"), general = campo("Sobre toda la presentación");
  const enviar = el("button", "enviar", "Enviar comentarios");
  enviar.type = "button";
  enviar.disabled = true;
  const estado = el("p", "estado-notas", "Cargando…");
  estado.setAttribute("role", "status");
  panel.append(cerrarBoton, titulo, propia.l, general.l, enviar, estado);
  document.body.append(panel);

  let datos = null, actual = "", espera = 0, cargando = null, cadena = Promise.resolve();

  const rellenar = () => {
    if (!datos) return;
    propia.t.value = datos.laminas[actual]?.nota ?? "";
    general.t.value = datos.general;
  };

  async function cargar() {
    try {
      const r = await fetch(url, { cache: "no-store" });
      if (!r.ok) throw new Error();
      const p = (await r.json()).presentacion ?? {};
      datos = { estado: p.estado ?? "borrador", enviado: p.enviado ?? null, general: p.general ?? "", laminas: p.laminas ?? {} };
      propia.t.disabled = general.t.disabled = enviar.disabled = false;
      estado.textContent = datos.estado === "enviado" ? "Comentarios enviados." : "";
      rellenar();
    } catch {
      cargando = null;
      estado.textContent = "No pude leer los comentarios. Cierra y vuelve a abrir el panel.";
    }
  }

  function guardar(mensaje) {
    clearTimeout(espera);
    espera = 0;
    const cuerpo = JSON.stringify({ seccion: "presentacion", datos });
    cadena = cadena.then(async () => {
      try {
        const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: cuerpo, keepalive: cuerpo.length < 60000 });
        if (!r.ok) throw new Error();
        estado.textContent = mensaje;
      } catch {
        estado.textContent = "No se pudo guardar. Revisa que el servidor siga encendido.";
      }
    });
  }

  const alEscribir = () => {
    if (!datos) return;
    datos.laminas[actual] = { nota: propia.t.value };
    datos.general = general.t.value;
    datos.estado = "borrador";
    estado.textContent = "Guardando…";
    clearTimeout(espera);
    espera = setTimeout(() => guardar("Guardado."), 700);
  };
  propia.t.addEventListener("input", alEscribir);
  general.t.addEventListener("input", alEscribir);
  enviar.addEventListener("click", () => {
    datos.estado = "enviado";
    datos.enviado = new Date().toISOString();
    guardar("Comentarios enviados. Avísale a tu agente.");
  });
  addEventListener("pagehide", () => { if (espera) guardar("Guardado."); });

  const api = {
    get abiertas() { return !panel.hidden; },
    lamina(id) {
      actual = id;
      propia.s.textContent = `Sobre esta lámina (${id})`;
      rellenar();
    },
    alternar() { if (panel.hidden) api.abrir(); else api.cerrar(); },
    abrir() {
      panel.hidden = false;
      document.body.classList.add("con-notas");
      cargando ??= cargar();
      cargando.then(() => propia.t.focus({ preventScroll: true }));
      alCambiarAncho();
    },
    cerrar() {
      if (espera) guardar("Guardado.");
      panel.hidden = true;
      document.body.classList.remove("con-notas");
      document.activeElement?.blur();
      alCambiarAncho();
    },
  };
  cerrarBoton.addEventListener("click", () => api.cerrar());
  return api;
}
