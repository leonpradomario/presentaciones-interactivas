import { el, texto } from "../js/util.js";

export function crear(lamina) {
  const elemento = el("section", "lamina de-texto");
  elemento.append(el("h2", "titulo", texto(lamina.titulo, "titulo")));
  const cuerpo = el("div", "cuerpo");
  for (const parrafo of [lamina.cuerpo ?? []].flat()) cuerpo.append(el("p", "", parrafo));
  elemento.append(cuerpo);
  return { elemento, pasos: 0, irAPaso() {}, entrar() {}, salir() {}, destruir() {} };
}
