import { codigoQR, el, texto } from "../js/util.js";

export function crear(lamina) {
  const elemento = el("section", "lamina cierre");
  const bloque = el("div", "bloque");
  bloque.append(el("h2", "titulo", texto(lamina.titulo, "titulo")));
  if (lamina.bajada) bloque.append(el("p", "bajada", lamina.bajada));
  elemento.append(bloque);
  if (lamina.enlace) {
    const url = String(lamina.enlace);
    const lado = el("div", "destino");
    const marco = el("div", "marco-qr");
    marco.append(codigoQR(url, 440));
    const visible = url.replace(/^https?:\/\//, "");
    if (/^https?:\/\//i.test(url)) {
      const a = el("a", "enlace", visible);
      Object.assign(a, { href: url, target: "_blank", rel: "noopener noreferrer" });
      bloque.append(a);
    } else bloque.append(el("p", "enlace", visible));
    lado.append(marco);
    elemento.append(lado);
  }
  return { elemento, pasos: 0, irAPaso() {}, entrar() {}, salir() {}, destruir() {} };
}
