import { el, texto } from "../js/util.js";

export function crear(lamina, ctx) {
  const elemento = el("section", "lamina portada");
  const titulo = texto(lamina.titulo, "titulo");
  let visor = null;
  if (lamina.modelo) {
    visor = ctx.crearVisor({ nombre: lamina.modelo, modo: "fondo" });
    elemento.classList.add("con-modelo");
    elemento.append(visor.elemento);
  }
  const bloque = el("div", "bloque");
  bloque.append(el("h1", "titulo", titulo));
  if (lamina.bajada) bloque.append(el("p", "bajada", lamina.bajada));
  if (ctx.autor) bloque.append(el("p", "autor", ctx.autor));
  elemento.append(bloque);
  return {
    elemento, pasos: 0, irAPaso() {},
    entrar() { visor?.entrar(); },
    salir() { visor?.salir(); },
    destruir() { visor?.destruir(); },
  };
}
