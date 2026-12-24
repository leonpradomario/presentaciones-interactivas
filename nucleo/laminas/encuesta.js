import { codigoQR, el, exigir, texto } from "../js/util.js";

export function crear(lamina, ctx) {
  const elemento = el("section", "lamina de-encuesta");
  elemento.append(el("h2", "titulo", texto(lamina.pregunta, "pregunta")));
  exigir(Array.isArray(lamina.opciones) && lamina.opciones.length >= 2 && lamina.opciones.length <= 6, "«opciones» debe tener de 2 a 6 textos.");

  const lado = el("div", "votar");
  const resultados = el("div", "resultados");
  resultados.dataset.cuantas = lamina.opciones.length;
  const filas = lamina.opciones.map((op) => {
    const fila = el("div", "opcion");
    const cabeza = el("div", "cabeza"), cifra = el("span", "conteo", "0 · 0 %");
    cabeza.append(el("span", "nombre", op), cifra);
    const barra = el("div", "barra"), relleno = el("div", "relleno");
    barra.append(relleno);
    fila.append(cabeza, barra);
    resultados.append(fila);
    return { cifra, relleno };
  });
  const total = el("p", "total", "0 votos");
  const estado = el("p", "estado-encuesta");
  estado.setAttribute("role", "status");
  resultados.append(total);
  elemento.append(lado, resultados, estado);

  const pintar = (conteos) => {
    const suma = conteos.reduce((a, b) => a + b, 0);
    filas.forEach((f, i) => {
      const n = conteos[i] ?? 0, parte = suma ? n / suma : 0;
      f.cifra.textContent = `${n} · ${Math.round(parte * 100)} %`;
      f.relleno.style.transform = `scaleX(${parte})`;
    });
    total.textContent = suma === 1 ? "1 voto" : `${suma} votos`;
  };
  const avisar = (mensaje) => { estado.textContent = mensaje; };

  let eventos = null, temporizador = 0, activa = false;
  const servidor = ctx.servidor;

  if (!servidor) {
    lado.append(el("p", "demo", "Modo demostración: votos simulados"),
      el("p", "demo-ayuda", "Para que la sala vote con su celular, abre la presentación con node servidor.mjs"));
  } else if (servidor.urlVoto) {
    const marco = el("div", "marco-qr");
    marco.append(codigoQR(servidor.urlVoto, 480));
    lado.append(marco, el("p", "url-voto", servidor.urlVoto.replace(/^https?:\/\//, "")));
    if (servidor.ipDetectada === false) lado.append(el("p", "demo-ayuda", "No se detectó la red: inicia el servidor con --ip y la dirección de tu laptop."));
  }

  const abrir = () => ctx.activar(lamina.id).then(
    () => { if (activa) avisar(""); },
    (e) => { if (activa) avisar("No se pudo abrir la votación: " + e.message); });

  return {
    elemento, pasos: 0, irAPaso() {},
    entrar() {
      activa = true;
      if (!servidor) {
        const conteos = lamina.opciones.map(() => 0);
        pintar(conteos);
        const votar = () => {
          conteos[Math.floor(Math.random() ** 1.5 * conteos.length)]++;
          pintar(conteos);
        };
        if (!ctx.movimiento) { for (let i = 0; i < 24; i++) votar(); return; }
        let n = 0;
        temporizador = setInterval(() => { votar(); if (++n >= 30) clearInterval(temporizador); }, 350);
        return;
      }
      if (servidor.error) { avisar(servidor.error); return; }
      abrir();
      let perdida = false;
      eventos = new EventSource("../api/eventos");
      eventos.addEventListener("sala", (ev) => {
        const sala = JSON.parse(ev.data).activa;
        if (sala?.clave === `${ctx.slug}/${lamina.id}`) pintar(sala.conteos);
      });
      eventos.onopen = () => { if (perdida) { perdida = false; abrir(); } };
      eventos.onerror = () => { perdida = true; avisar("Se perdió la conexión con el servidor. Reconectando…"); };
    },
    salir() {
      if (!activa) return;
      activa = false;
      clearInterval(temporizador);
      eventos?.close();
      eventos = null;
      if (servidor && !servidor.error) ctx.activar(null).catch(() => {});
    },
    destruir() {},
  };
}
