// Motor de la presentación: carga el contenido, escala el escenario y navega.
import { el } from "./util.js";
import { crearNotas } from "./notas.js";

const TIPOS = ["portada", "texto", "pasos", "datos", "imagen", "modelo3d", "encuesta", "cierre"];
const FORMATO = /^[a-z0-9][a-z0-9-]{0,60}$/;

const parametros = new URLSearchParams(location.search);
const slug = parametros.get("p") ?? "";
const final = parametros.get("final") === "1";
const reducido = matchMedia("(prefers-reduced-motion: reduce)");

const escenario = document.getElementById("escenario");
const sala = document.getElementById("sala");
const control = document.getElementById("control");
const contador = document.getElementById("contador");
const botonNotas = document.getElementById("boton-notas");

let datos, indice = -1, paso = 0, actual = null, escala = 1, turno = 0;
let servidor = null, notas = null, cadenaActiva = Promise.resolve();
const modulos = {};

function escalar() {
  const w = sala.clientWidth, h = sala.clientHeight;
  escala = Math.min(w / 1920, h / 1080);
  escenario.style.transform = `translate(${(w - 1920 * escala) / 2}px, ${(h - 1080 * escala) / 2}px) scale(${escala})`;
}
new ResizeObserver(escalar).observe(sala);
escalar();

function error(titulo, detalle) {
  const s = el("section", "lamina mensaje");
  s.append(el("h1", "titulo", titulo), el("p", "", detalle));
  const a = el("a", "", "Volver a la lista");
  a.href = "inicio.html";
  s.append(a);
  escenario.replaceChildren(s);
  control.hidden = true;
}

function hoja(href) {
  return new Promise((resolver) => {
    const l = el("link");
    l.rel = "stylesheet";
    l.href = href;
    l.onload = () => resolver(true);
    l.onerror = () => resolver(false);
    document.head.append(l);
  });
}

async function leerContenido() {
  if (!FORMATO.test(slug)) return error("Falta elegir la presentación", "Abre esta página con ?p=nombre-de-la-presentacion.");
  let respuesta;
  try { respuesta = await fetch(`../presentaciones/${slug}/contenido.json`, { cache: "no-store" }); }
  catch { return error("No pude leer la presentación", "Revisa que el servidor siga encendido y recarga."); }
  if (!respuesta.ok) return error("Todavía no hay contenido", `No encontré presentaciones/${slug}/contenido.json.`);
  try {
    const json = JSON.parse(await respuesta.text());
    if (!Array.isArray(json?.laminas) || !json.laminas.length) throw new Error("falta la lista «laminas».");
    return json;
  } catch (e) {
    error("El contenido tiene un error", `presentaciones/${slug}/contenido.json: ${e.message}`);
  }
}

// Sin servidor (web estática) devuelve null y las encuestas pasan a demostración.
async function buscarServidor() {
  try {
    const r = await fetch("../api/estado", { cache: "no-store" });
    if (r.status === 404) return null;
    if (!(r.headers.get("content-type") ?? "").includes("json")) return r.ok ? null : { error: `El servidor respondió ${r.status}.` };
    const json = await r.json();
    return json.ok ? json : { error: json.error ?? `El servidor respondió ${r.status}.` };
  } catch {
    return null;
  }
}

// En fila: el cierre de una encuesta nunca puede llegar después de abrir la siguiente.
function activar(lamina) {
  const tarea = cadenaActiva.catch(() => {}).then(async () => {
    const r = await fetch("../api/activa", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ presentacion: slug, lamina }),
      keepalive: true,
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `respuesta ${r.status}`);
  });
  cadenaActiva = tarea;
  return tarea;
}

const ctx = {
  slug,
  base: `../presentaciones/${slug}/`,
  get movimiento() { return !reducido.matches; },
  get servidor() { return servidor; },
  get autor() { return datos.autor; },
  activar,
  crearVisor(opciones) {
    if (!modulos.visor) throw new Error("este navegador no pudo iniciar el 3D.");
    return modulos.visor({ ...opciones, movimiento: !reducido.matches, escala: () => escala });
  },
};

function fabricar(lamina) {
  try {
    if (!lamina || typeof lamina !== "object") throw new Error("la lámina está vacía.");
    if (!TIPOS.includes(lamina.tipo)) throw new Error(`no conozco el tipo «${lamina.tipo}».`);
    const s = modulos[lamina.tipo](lamina, ctx);
    if (lamina.fuente) s.elemento.append(el("p", "fuente", lamina.fuente));
    return s;
  } catch (e) {
    console.warn(e);
    const elemento = el("section", "lamina mensaje");
    elemento.append(el("h2", "titulo", "Esta lámina no se puede mostrar"), el("p", "", `Lámina «${lamina?.id ?? indice + 1}»: ${e.message}`));
    return { elemento, pasos: 0, irAPaso() {}, entrar() {}, salir() {}, destruir() {} };
  }
}

const idDe = (i) => datos.laminas[i]?.id ?? String(i + 1);

function mostrar(i, enPaso = 0) {
  i = Math.min(datos.laminas.length - 1, Math.max(0, i));
  const vuelta = ++turno;
  actual?.salir();
  actual?.destruir();
  indice = i;
  actual = fabricar(datos.laminas[i]);
  paso = enPaso === "final" ? actual.pasoFinal ?? actual.pasos : Math.min(actual.pasos, enPaso);
  actual.elemento.classList.add("entrando");
  escenario.replaceChildren(actual.elemento);
  actual.irAPaso(paso, { inmediato: true });
  actual.entrar();
  if (vuelta !== turno) return;
  contador.textContent = `${i + 1} / ${datos.laminas.length}`;
  history.replaceState(null, "", "#" + idDe(i));
  notas?.lamina(idDe(i));
}

function avanzar() {
  if (paso < actual.pasos) actual.irAPaso(++paso);
  else if (indice < datos.laminas.length - 1) mostrar(indice + 1);
}
// Hacia atrás se llega a la lámina anterior con todos sus pasos.
function retroceder() {
  if (paso > 0) actual.irAPaso(--paso);
  else if (indice > 0) mostrar(indice - 1, "final");
}

function pantallaCompleta() {
  if (document.fullscreenElement) document.exitFullscreen();
  else document.documentElement.requestFullscreen?.().catch(() => {});
}

function alPulsar(ev) {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  const t = ev.target;
  if (t.closest?.("input, textarea, select, [contenteditable]")) {
    if (ev.key === "Escape") notas?.cerrar();
    return;
  }
  // Espacio y Enter sobre un botón o enlace lo activan, no cambian de lámina.
  if ((ev.key === " " || ev.key === "Enter") && t.closest?.("button, a")) return;
  const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
  if (k === "ArrowRight" || k === " " || k === "PageDown") avanzar();
  else if (k === "ArrowLeft" || k === "PageUp") retroceder();
  else if (k === "Home") mostrar(0);
  else if (k === "End") mostrar(datos.laminas.length - 1);
  else if (k === "f") pantallaCompleta();
  else if (k === "n") notas?.alternar();
  else if (k === "Escape") { if (notas?.abiertas) notas.cerrar(); else if (document.fullscreenElement) document.exitFullscreen(); }
  else if (!actual.tecla?.(ev)) return;
  ev.preventDefault();
}

function escucharGestos() {
  const interactivo = "button, a, input, textarea, select, video, [data-interactivo]";
  let inicio = null, deslizado = false;
  escenario.addEventListener("pointerdown", (ev) => {
    deslizado = false;
    inicio = ev.pointerType !== "mouse" && !ev.target.closest(interactivo) ? { x: ev.clientX, y: ev.clientY } : null;
  });
  escenario.addEventListener("pointerup", (ev) => {
    if (!inicio) return;
    const dx = ev.clientX - inicio.x, dy = ev.clientY - inicio.y;
    inicio = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    deslizado = true;
    if (dx < 0) avanzar(); else retroceder();
  });
  escenario.addEventListener("click", (ev) => {
    if (!deslizado && !ev.target.closest(interactivo)) avanzar();
    deslizado = false;
  });
}

let reposo = 0;
function despertar() {
  control.classList.remove("tenue");
  clearTimeout(reposo);
  reposo = setTimeout(() => control.classList.add("tenue"), 2500);
}

async function iniciar() {
  const json = await leerContenido();
  if (!json) return;
  datos = json;
  document.title = String(datos.titulo ?? "Presentación");
  const estilo = ["noche", "papel", "pizarra", "propio"].includes(datos.estilo) ? datos.estilo : "noche";
  await hoja(`estilos/${estilo === "propio" ? "noche" : estilo}.css`);
  if (estilo === "propio") await hoja(`../presentaciones/${slug}/estilo.css`);
  await document.fonts.ready;

  const cargados = await Promise.all(TIPOS.map((t) => import(`../laminas/${t}.js`)));
  cargados.forEach((m, i) => { modulos[TIPOS[i]] = m.crear; });
  // Si el 3D no carga, el resto de la presentación sigue funcionando.
  try { modulos.visor = (await import("./visor3d.js")).crearVisor; } catch (e) { console.error(e); }
  servidor = await buscarServidor();
  if (servidor && !servidor.error) {
    notas = crearNotas({ slug, alCambiarAncho: escalar });
    botonNotas.hidden = false;
    botonNotas.addEventListener("click", () => notas.alternar());
  }

  document.getElementById("anterior").addEventListener("click", retroceder);
  document.getElementById("siguiente").addEventListener("click", avanzar);
  document.addEventListener("keydown", alPulsar);
  document.addEventListener("pointermove", despertar);
  escucharGestos();
  const porHash = () => datos.laminas.findIndex((_, i) => "#" + idDe(i) === decodeURIComponent(location.hash));
  addEventListener("hashchange", () => { const i = porHash(); if (i >= 0 && i !== indice) mostrar(i); });
  addEventListener("pagehide", () => actual?.salir());
  addEventListener("pageshow", (ev) => { if (ev.persisted) actual?.entrar(); });
  control.hidden = false;
  despertar();
  mostrar(Math.max(0, porHash()), final ? "final" : 0);
}

iniciar();
