import { qrcode } from "../vendor/qrcode/qrcode.js";

export function el(etiqueta, clase, texto) {
  const n = document.createElement(etiqueta);
  if (clase) n.className = clase;
  if (texto !== undefined && texto !== null) n.textContent = String(texto);
  return n;
}

export function svg(etiqueta, atributos = {}) {
  const n = document.createElementNS("http://www.w3.org/2000/svg", etiqueta);
  for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
  return n;
}

export const variable = (nombre) => getComputedStyle(document.documentElement).getPropertyValue(nombre).trim();

export function exigir(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

export const texto = (v, campo) => {
  exigir(typeof v === "string" && v.trim() !== "", `falta el campo «${campo}».`);
  return v;
};

// QR negro sobre blanco con su margen de silencio de 4 módulos, sea cual sea el estilo.
export function codigoQR(contenido, lado) {
  const qr = qrcode(0, "M");
  qr.addData(contenido);
  qr.make();
  const n = qr.getModuleCount(), m = 4;
  let d = "";
  for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) if (qr.isDark(f, c)) d += `M${c + m} ${f + m}h1v1h-1z`;
  const s = svg("svg", { viewBox: `0 0 ${n + m * 2} ${n + m * 2}`, width: lado, height: lado, class: "qr", role: "img", "aria-label": "Código QR: " + contenido, "shape-rendering": "crispEdges" });
  s.append(svg("rect", { width: n + m * 2, height: n + m * 2, fill: "#fff" }), svg("path", { d, fill: "#000" }));
  return s;
}
