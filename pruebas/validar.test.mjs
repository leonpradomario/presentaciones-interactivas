import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validar, contraste } from '../herramientas/validar.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'val-'));
after(() => fs.rmSync(raiz, { recursive: true, force: true }));

const escribir = (ruta, v) => {
  const f = path.join(raiz, ruta);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v));
};
escribir('modelos/cubo.js', `import { Vector3 } from 'three';
export const meta = { nombre: 'Cubo', descripcion: 'x' };
export function crear({ THREE }) {
  return { grupo: new THREE.Group(), piezas: [{ nombre: 'tapa', objeto: new THREE.Mesh(), detalle: 'Tapa.', desarmada: new Vector3().toArray() }], camara: {} };
}`);
escribir('presentaciones/bien/medios/foto.png', 'x');

const contenido = (laminas, extra) => ({ titulo: 't', autor: 'a', estilo: 'noche', laminas, ...extra });

test('un contenido correcto no da errores', async () => {
  escribir('presentaciones/bien/contenido.json', contenido([
    { id: 'a', tipo: 'portada', titulo: 't', bajada: 'b', modelo: 'cubo' },
    { id: 'b', tipo: 'datos', titulo: 't', cifras: [{ valor: 3, etiqueta: 'e', origen: 'dato' }] },
    { id: 'c', tipo: 'imagen', archivo: 'foto.png', alt: 'foto' },
    { id: 'd', tipo: 'modelo3d', titulo: 't', modelo: 'cubo', recorrido: ['tapa'] },
  ]));
  assert.deepEqual(await validar('bien', { raiz }), { errores: [], avisos: [] });
});

test('detecta cada problema', async () => {
  escribir('presentaciones/mal/contenido.json', contenido([
    { id: 'a', tipo: 'datos', titulo: 't', cifras: [{ valor: 3, etiqueta: 'e' }] },
    { id: 'a', tipo: 'imagen', archivo: '../contenido.json', alt: 'x' },
    { id: 'b', tipo: 'imagen', archivo: 'no.png', alt: 'x' },
    { id: 'c', tipo: 'modelo3d', titulo: 't', modelo: 'cubo', recorrido: ['rueda'] },
    { id: 'd', tipo: 'modelo3d', titulo: 't', modelo: 'fantasma' },
    { id: 'e', tipo: 'encuesta', pregunta: 'p', opciones: ['x'.repeat(41)] },
    { id: 'f', tipo: 'texto', titulo: 'x'.repeat(71), cuerpo: 'y'.repeat(221) },
    { id: 'g', tipo: 'raro' },
    { id: 'h', tipo: 'encuesta', pregunta: 'p', opciones: ['si', 'x'.repeat(41)] },
  ]));
  const { errores, avisos } = await validar('mal', { raiz });
  const todo = errores.join('\n');
  for (const esperado of [/origen/, /repetido/, /dentro de medios/, /no existe medios\/no\.png/, /«rueda»/, /fantasma\.js/, /2 a 6/, /tipo «raro»/]) {
    assert.match(todo, esperado);
  }
  assert.equal(avisos.length, 3, avisos.join('\n'));
});

test('cruza ids con el boceto, mide el tiempo y el modelo', async () => {
  const lamina = (id, tipo, segundos) => ({ id, tipo, titulo: 't', mensaje: 'm', contenido: [], propuesta: 'p', segundos });
  escribir('modelos/hundido.js', `export function crear({ THREE }) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 1)); const grupo = new THREE.Group(); grupo.add(m);
    return { grupo, piezas: [{ nombre: 'bloque', objeto: m }], camara: {} };
  }`);
  escribir('presentaciones/cruce/boceto.json', {
    titulo: 't', publico: 'p', minutos: 2, idea: 'i', estilo: { recomendado: 'noche', motivo: 'm' }, fuentes: [], preguntas: [],
    etapas: [{ id: 'e', nombre: 'n', proposito: 'p', laminas: [lamina('uno', 'modelo3d', 80), lamina('dos', 'encuesta', 40)] }],
  });
  escribir('presentaciones/cruce/contenido.json', { titulo: 't', estilo: 'noche', laminas: [
    { id: 'uno', tipo: 'modelo3d', titulo: 't', modelo: 'hundido' },
    { id: 'tres', tipo: 'datos', titulo: 't', cifras: [{ valor: 34, unidad: 'm', etiqueta: 'e', origen: 'supuesto' }] },
  ] });
  const { errores, avisos } = await validar('cruce', { raiz });
  assert.deepEqual(errores, []);
  const todo = avisos.join('\n');
  for (const esperado of [/faltan láminas del boceto \(dos\)/, /no están en el boceto \(tres\)/, /60 segundos/, /entre 60 % y 90 %/, /«desarmada»/, /apoyarse en 0/, /de radio/]) assert.match(todo, esperado);
});

test('contraste del estilo propio', async () => {
  assert.ok(Math.abs(contraste([0, 0, 0], [255, 255, 255]) - 21) < 0.01);
  escribir('presentaciones/propio/contenido.json', contenido([{ id: 'a', tipo: 'texto', titulo: 't' }], { estilo: 'propio' }));
  assert.match((await validar('propio', { raiz })).errores.join(), /falta estilo\.css/);
  escribir('presentaciones/propio/estilo.css', ':root{--fondo:#fff;--texto:#999;--texto-2:#555;--acento:#000;--sobre-acento:#fff}');
  const { errores } = await validar('propio', { raiz });
  assert.equal(errores.length, 1);
  assert.match(errores[0], /--texto sobre --fondo/);
});

test('boceto: JSON roto, fuentes e ids', async () => {
  escribir('presentaciones/roto/boceto.json', '{');
  assert.match((await validar('roto', { raiz })).errores.join(), /JSON inválido/);
  escribir('presentaciones/fuente/boceto.json', {
    titulo: 't', publico: 'p', idea: 'i', minutos: 1, estilo: { recomendado: 'papel', motivo: 'm' }, fuentes: [], preguntas: [],
    etapas: [{ id: 'e', nombre: 'n', proposito: 'p', laminas: [{ id: 'l', tipo: 'texto', titulo: 't', mensaje: 'm', contenido: [], propuesta: 'p', segundos: 60, fuentes: ['f9'] }] }],
  });
  assert.deepEqual((await validar('fuente', { raiz })).errores, ['boceto.json: lámina «l»: la fuente «f9» no está en «fuentes».']);
  assert.ok((await validar('../x', { raiz })).errores.length);
});

test('nueva.mjs crea un boceto válido y no sobrescribe; esperar-notas entrega una vez', async () => {
  const slug = `prueba-temporal-${process.pid}`;
  const carpeta = path.join(repo, 'presentaciones', slug);
  const correr = (guion, ...args) => {
    try {
      return { codigo: 0, salida: execFileSync(process.execPath, [path.join(repo, 'herramientas', guion), ...args], { encoding: 'utf8', stdio: 'pipe' }) };
    } catch (e) { return { codigo: e.status, salida: `${e.stdout}${e.stderr}` }; }
  };
  try {
    assert.equal(correr('nueva.mjs', slug, 'Una charla').codigo, 0);
    assert.deepEqual((await validar(slug)).errores, []);
    assert.equal(correr('nueva.mjs', slug, 'Otra').codigo, 1);
    assert.equal(correr('nueva.mjs', '../fuera', 'x').codigo, 1);
    assert.equal(correr('esperar-notas.mjs', slug, '--minutos', '0.005').codigo, 2);
    fs.writeFileSync(path.join(carpeta, 'notas.json'), JSON.stringify({
      boceto: { estado: 'enviado', enviado: '2026-01-01T00:00:00.000Z', estilo: 'papel', general: 'todo bien', etapas: { apertura: 'más corta' }, laminas: { portada: { decision: 'cambiar', nota: 'otro título' } } },
    }));
    const r = correr('esperar-notas.mjs', slug, '--minutos', '0.005');
    assert.equal(r.codigo, 0);
    for (const t of [/Estilo: papel/, /todo bien/, /más corta/, /\[CAMBIAR\] portada/, /otro título/]) assert.match(r.salida, t);
    assert.equal(correr('esperar-notas.mjs', slug, '--minutos', '0.005').codigo, 2, 'ya leído');
    assert.equal(correr('esperar-notas.mjs', slug, '--ahora').codigo, 0);
  } finally { fs.rmSync(carpeta, { recursive: true, force: true }); }
});
