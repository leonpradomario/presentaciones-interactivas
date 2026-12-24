import { el, exigir, texto } from "../js/util.js";

export function crear(lamina) {
  const elemento = el("section", "lamina de-pasos");
  elemento.append(el("h2", "titulo", texto(lamina.titulo, "titulo")));
  exigir(Array.isArray(lamina.pasos) && lamina.pasos.length >= 2 && lamina.pasos.length <= 5, "«pasos» debe tener de 2 a 5 elementos.");
  const lista = el("ol", "secuencia");
  lista.style.setProperty("--columnas", lamina.pasos.length);
  const items = lamina.pasos.map((p) => {
    const li = el("li");
    li.append(el("h3", "", texto(p?.titulo, "pasos.titulo")));
    if (p.detalle) li.append(el("p", "", p.detalle));
    lista.append(li);
    return li;
  });
  elemento.append(lista);
  return {
    elemento,
    pasos: items.length - 1,
    irAPaso(n) {
      items.forEach((li, i) => {
        li.classList.toggle("visible", i <= n);
        li.classList.toggle("actual", i === n);
        li.setAttribute("aria-hidden", String(i > n));
      });
    },
    entrar() {}, salir() {}, destruir() {},
  };
}
