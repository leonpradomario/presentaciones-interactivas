// Espera a que el usuario envíe sus comentarios y los imprime.
// Uso: node herramientas/esperar-notas.mjs <slug> [--seccion boceto|presentacion] [--minutos 60] [--ahora]
// Sale con 0 al imprimirlos, 2 si vence el tiempo, 1 si algo está mal.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const valor = (nombre, defecto) => {
  const i = args.indexOf(nombre);
  return i >= 0 ? args[i + 1] : defecto;
};
const slug = args[0];
const seccion = valor('--seccion', 'boceto');
const minutos = Number(valor('--minutos', 60));
const ahora = args.includes('--ahora');

if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(slug ?? '') || !['boceto', 'presentacion'].includes(seccion) || !(minutos > 0)) {
  console.error('Uso: node herramientas/esperar-notas.mjs <slug> [--seccion boceto|presentacion] [--minutos 60] [--ahora]');
  process.exit(1);
}

const carpeta = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), 'presentaciones', slug);
if (!fs.existsSync(carpeta)) {
  console.error(`No existe presentaciones/${slug}/.`);
  process.exit(1);
}
// Marca del último envío ya entregado: así no se pierde uno que llegó antes de arrancar.
const marca = path.join(carpeta, `.leido-${seccion}`);
const arranque = Date.now();

const leer = (nombre) => {
  try { return JSON.parse(fs.readFileSync(path.join(carpeta, nombre), 'utf8')); } catch { return null; }
};
const sangrar = (t) => String(t).split('\n').join('\n      ');

function imprimir(s) {
  const boceto = leer('boceto.json');
  const contenido = leer('contenido.json');
  console.log(`Comentarios de ${seccion} · ${slug}`);
  console.log(s.estado === 'enviado' ? `Enviado: ${s.enviado}` : 'Todavía sin enviar (borrador).');
  if (seccion === 'boceto') {
    console.log(`Estilo: ${s.estilo || `sin elegir (recomendado: ${boceto?.estilo?.recomendado ?? '?'})`}`);
  }
  console.log(`Nota general: ${s.general?.trim() ? sangrar(s.general) : '(sin nota)'}`);

  const notas = s.laminas ?? {};
  const grupos = seccion === 'boceto' || !contenido
    ? (boceto?.etapas ?? [])
    : [{ nombre: 'Láminas', laminas: contenido.laminas ?? [] }];
  const vistas = new Set();
  const nombres = { va: 'VA ASÍ', cambiar: 'CAMBIAR', quitar: 'QUITAR', '': 'SIN REVISAR' };
  const linea = (id, titulo) => {
    const n = Object.hasOwn(notas, id) ? notas[id] : {};
    const comentario = n.nota?.trim();
    if (seccion === 'presentacion' && !comentario) return;
    const decision = seccion === 'boceto' ? `[${nombres[n.decision ?? '']}] ` : '';
    console.log(`  - ${decision}${id}${titulo ? ` · ${titulo}` : ''}`);
    if (comentario) console.log(`      ${sangrar(comentario)}`);
  };
  for (const g of grupos) {
    console.log(`\n${g.nombre ?? g.id}`);
    if (g.id && s.etapas?.[g.id]?.trim()) console.log(`  Comentario de la etapa: ${sangrar(s.etapas[g.id])}`);
    for (const l of g.laminas ?? []) {
      vistas.add(l.id);
      linea(l.id, l.titulo ?? l.pregunta);
    }
  }
  const sueltas = Object.keys(notas).filter((id) => !vistas.has(id));
  if (sueltas.length) {
    console.log('\nComentarios sobre láminas que ya no están');
    for (const id of sueltas) linea(id);
  }
}

function revisar() {
  const s = leer('notas.json')?.[seccion];
  if (!ahora) {
    if (s?.estado !== 'enviado' || !s.enviado) return false;
    let leido = '';
    try { leido = fs.readFileSync(marca, 'utf8').trim(); } catch { /* nunca se leyó */ }
    if (leido === s.enviado && !(Date.parse(s.enviado) >= arranque)) return false;
  }
  imprimir(s ?? { estado: 'borrador', laminas: {} });
  if (s?.estado === 'enviado' && s.enviado) fs.writeFileSync(marca, `${s.enviado}\n`);
  return true;
}

if (!revisar()) {
  const limite = arranque + minutos * 60000;
  const reloj = setInterval(() => {
    if (revisar()) clearInterval(reloj);
    else if (Date.now() >= limite) {
      clearInterval(reloj);
      console.error(`Pasaron ${minutos} min sin comentarios enviados. Con --ahora ves lo que haya.`);
      process.exitCode = 2;
    }
  }, Math.min(1000, minutos * 60000));
}
