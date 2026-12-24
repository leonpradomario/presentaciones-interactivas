import { el, exigir, texto } from "../js/util.js";

export function crear(lamina, ctx) {
  const elemento = el("section", "lamina de-imagen");
  const archivo = texto(lamina.archivo, "archivo");
  const alt = texto(lamina.alt, "alt");
  exigir(!/(^|[\\/])\.\.([\\/]|$)|^[a-z]+:|^[\\/]/i.test(archivo), "«archivo» debe ser un nombre dentro de la carpeta medios/.");
  elemento.classList.add(lamina.encaje === "contener" ? "contener" : "cubrir");
  if (lamina.titulo) elemento.classList.add("con-titulo");
  const esVideo = /\.(mp4|webm)$/i.test(archivo);
  const medio = el(esVideo ? "video" : "img", "medio");
  if (esVideo) {
    Object.assign(medio, { muted: true, loop: true, playsInline: true, preload: "auto", controls: !ctx.movimiento });
    medio.setAttribute("aria-label", alt);
  } else medio.alt = alt;
  medio.addEventListener("error", () => medio.replaceWith(el("p", "aviso-lamina", `No encontré el archivo medios/${archivo}.`)));
  medio.src = ctx.base + "medios/" + archivo.split("/").map(encodeURIComponent).join("/");
  elemento.append(medio);
  if (lamina.titulo) elemento.append(el("h2", "titulo", lamina.titulo));
  if (lamina.credito) elemento.append(el("p", "credito", lamina.credito));
  return {
    elemento, pasos: 0, irAPaso() {},
    entrar() { if (esVideo && ctx.movimiento) medio.play().catch(() => {}); },
    salir() { if (esVideo) medio.pause(); },
    destruir() { if (esVideo) { medio.removeAttribute("src"); medio.load(); } },
  };
}
