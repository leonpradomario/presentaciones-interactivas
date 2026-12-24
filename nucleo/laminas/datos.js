import { el, exigir, texto } from "../js/util.js";

export function crear(lamina, ctx) {
  const elemento = el("section", "lamina de-datos");
  elemento.append(el("h2", "titulo", texto(lamina.titulo, "titulo")));
  exigir(Array.isArray(lamina.cifras) && lamina.cifras.length >= 1 && lamina.cifras.length <= 4, "«cifras» debe tener de 1 a 4 elementos.");
  const fila = el("div", "cifras");
  fila.dataset.cuantas = lamina.cifras.length;
  const contadores = [];
  for (const c of lamina.cifras) {
    exigir(c && (typeof c.valor === "number" || typeof c.valor === "string"), "cada cifra necesita «valor».");
    exigir(c.origen === "dato" || c.origen === "supuesto", "cada cifra necesita «origen»: \"dato\" o \"supuesto\".");
    const bloque = el("div", "cifra " + c.origen);
    const unidad = typeof c.unidad === "string" && c.unidad.trim() ? `\u00a0${c.unidad.trim()}` : "";
    const valor = el("p", "valor", c.valor + unidad);
    if ((c.valor + unidad).length > 6) valor.classList.add("largo");
    if (typeof c.valor === "number") {
      const decimales = (String(c.valor).split(".")[1] ?? "").length;
      contadores.push({ valor, unidad, hasta: c.valor, formato: new Intl.NumberFormat("es-PE", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }) });
    }
    bloque.append(valor, el("p", "etiqueta-cifra", texto(c.etiqueta, "etiqueta")), el("p", "origen", c.origen === "dato" ? "Dato" : "Supuesto"));
    fila.append(bloque);
  }
  elemento.append(fila);
  let cuadro = 0;
  return {
    elemento, pasos: 0, irAPaso() {},
    entrar() {
      // Cada cifra se achica hasta caber en su columna, en una sola línea.
      for (const v of fila.querySelectorAll(".valor")) {
        const contador = contadores.find((c) => c.valor === v);
        if (contador) v.textContent = contador.formato.format(contador.hasta) + contador.unidad;
        v.style.fontSize = "";
        for (let px = parseFloat(getComputedStyle(v).fontSize); v.scrollWidth > v.clientWidth && px > 48; px -= 4) v.style.fontSize = px - 4 + "px";
      }
      const inicio = performance.now();
      const contar = (t) => {
        const k = ctx.movimiento ? Math.min(1, Math.max(0, (t - inicio) / 900)) : 1;
        for (const c of contadores) c.valor.textContent = c.formato.format(k === 1 ? c.hasta : c.hasta * (1 - (1 - k) ** 3)) + c.unidad;
        if (k < 1) cuadro = requestAnimationFrame(contar);
      };
      contar(inicio);
    },
    salir() { cancelAnimationFrame(cuadro); },
    destruir() {},
  };
}
