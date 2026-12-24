import { el, texto } from "../js/util.js";

export function crear(lamina, ctx) {
  const elemento = el("section", "lamina de-modelo");
  const titulo = texto(lamina.titulo, "titulo");
  const recorrido = Array.isArray(lamina.recorrido) ? lamina.recorrido : [];

  const detalle = el("div", "detalle");
  detalle.setAttribute("aria-live", "polite");
  const nombre = el("h3"), frase = el("p");
  detalle.append(nombre, frase);
  const ayuda = el("p", "ayuda", "Toca el modelo para desarmarlo");

  const visor = ctx.crearVisor({
    nombre: texto(lamina.modelo, "modelo"),
    modo: "interactivo",
    alCambiar({ abierto, pieza }) {
      elemento.classList.toggle("abierto", abierto);
      elemento.classList.toggle("con-detalle", Boolean(pieza));
      if (pieza) { nombre.textContent = pieza.nombre; frase.textContent = pieza.detalle; }
      ayuda.textContent = abierto ? (pieza ? "Toca el vacío para armarlo" : "Toca una pieza") : "Toca el modelo para desarmarlo";
    },
  });
  elemento.append(visor.elemento, el("h2", "titulo", titulo), detalle, ayuda);

  // 0 armado, 1 desarmado, 2…n+1 recorrido, último armado otra vez.
  const ultimo = recorrido.length + 2;
  return {
    elemento,
    pasos: ultimo,
    pasoFinal: 1,
    irAPaso(n, { inmediato = false } = {}) {
      if (n === 0 || n === ultimo) visor.armar(inmediato);
      else if (n === 1) visor.desarmar(inmediato);
      else visor.mostrarPieza(recorrido[n - 2], inmediato);
    },
    tecla(ev) {
      if (ev.key.toLowerCase() !== "d") return false;
      visor.alternar();
      return true;
    },
    entrar() { visor.entrar(); },
    salir() { visor.salir(); },
    destruir() { visor.destruir(); },
  };
}
