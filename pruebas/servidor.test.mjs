import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { crearServidor, detectarIp, esDeLaLaptop, rutaLimpia } from '../servidor.mjs';

let raiz, fuera, servidor, puerto, remota = '127.0.0.1';

const escribir = (ruta, texto) => {
  const f = path.join(raiz, ruta);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, texto);
};
const escuchar = (s, host) => new Promise((ok) => s.listen(0, host, () => ok(s.address().port)));
const cerrar = (s) => new Promise((ok) => { s.close(ok); s.closeAllConnections(); });

// http.request y no fetch: fetch normaliza «..» y no deja cambiar Host.
function pedir(ruta, { metodo = 'GET', cabeceras = {}, cuerpo, host = '127.0.0.1', p = puerto } = {}) {
  return new Promise((ok, mal) => {
    const req = http.request({ host, port: p, path: ruta, method: metodo, headers: cabeceras }, (res) => {
      let t = '';
      res.on('data', (d) => { t += d; });
      res.on('end', () => {
        let json;
        try { json = JSON.parse(t); } catch { /* no es JSON */ }
        ok({ estado: res.statusCode, texto: t, json, cabeceras: res.headers });
      });
    });
    req.on('error', mal);
    req.end(cuerpo);
  });
}
const enviar = (ruta, datos, cabeceras = {}) => pedir(ruta, {
  metodo: 'POST',
  cabeceras: { 'content-type': 'application/json', ...cabeceras },
  cuerpo: typeof datos === 'string' ? datos : JSON.stringify(datos),
});

before(async () => {
  raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'pres-'));
  fuera = fs.mkdtempSync(path.join(os.tmpdir(), 'fuera-'));
  escribir('secreto.txt', 'SECRETO');
  fs.writeFileSync(path.join(fuera, 'x.txt'), 'SECRETO');
  for (const f of ['nucleo/votar.html', 'nucleo/boceto.html', 'nucleo/js/votar.js', 'nucleo/css/votar.css', 'nucleo/estilos/noche.css', 'nucleo/fuentes/a.woff2']) escribir(f, 'ok');
  escribir('nucleo/.oculto', 'SECRETO');
  fs.symlinkSync(path.join(fuera, 'x.txt'), path.join(raiz, 'nucleo/enlace.txt'));
  fs.symlinkSync(path.join(raiz, 'nucleo/boceto.html'), path.join(raiz, 'nucleo/estilos/truco.css'));
  escribir('presentaciones/demo/contenido.json', JSON.stringify({
    titulo: 'Demo', laminas: [
      { id: 'voto', tipo: 'encuesta', pregunta: '¿Cuál?', opciones: ['A', 'B'] },
      { id: 'texto', tipo: 'texto', titulo: 'x' },
    ],
  }));
  servidor = crearServidor({ raiz, ip: '192.168.1.50', direccionRemota: () => remota });
  puerto = await escuchar(servidor, '127.0.0.1');
});

after(async () => {
  await cerrar(servidor);
  fs.rmSync(raiz, { recursive: true, force: true });
  fs.rmSync(fuera, { recursive: true, force: true });
});

test('no se puede salir de las carpetas permitidas', async () => {
  for (const ruta of [
    '/../secreto.txt', '/nucleo/../secreto.txt', '/nucleo/%2e%2e/secreto.txt', '/%2e%2e%2fsecreto.txt',
    '/nucleo/..%2fsecreto.txt', '/nucleo/%00', '/nucleo/votar.html%00.txt', '/nucleo/%', '/nucleo\\..\\secreto.txt',
    '/secreto.txt', '/nucleo/.oculto', '/nucleo/enlace.txt', '/nucleo/', '/nucleo', '//nucleo/votar.html',
  ]) {
    const r = await pedir(ruta);
    assert.ok([400, 404].includes(r.estado), `${ruta} → ${r.estado}`);
    assert.doesNotMatch(r.texto, /SECRETO/, ruta);
  }
  assert.equal((await pedir('/nucleo/boceto.html')).estado, 200, 'el servidor sigue vivo');
  assert.equal(rutaLimpia('/a/%2e%2e/b'), null);
  assert.equal(rutaLimpia('/a/%00'), null);
});

test('cabeceras, atajos y HEAD', async () => {
  const r = await pedir('/nucleo/boceto.html');
  assert.equal(r.cabeceras['x-content-type-options'], 'nosniff');
  assert.equal(r.cabeceras['cache-control'], 'no-store');
  assert.equal(r.cabeceras['referrer-policy'], 'no-referrer');
  assert.equal((await pedir('/boceto/demo')).cabeceras.location, '/nucleo/boceto.html?p=demo');
  assert.equal((await pedir('/p/demo')).cabeceras.location, '/nucleo/presentacion.html?p=demo');
  assert.equal((await pedir('/nucleo/boceto.html', { metodo: 'HEAD' })).texto, '');
  assert.equal((await pedir('/nucleo/boceto.html', { metodo: 'DELETE' })).estado, 405);
  const parcial = await pedir('/nucleo/boceto.html', { cabeceras: { range: 'bytes=1-1' } });
  assert.deepEqual([parcial.estado, parcial.texto], [206, 'k']);
});

test('desde una dirección que no es la laptop solo se abre lo de votar', async () => {
  remota = '192.168.1.77';
  try {
    for (const ruta of ['/', '/nucleo/boceto.html', '/boceto/demo', '/presentaciones/demo/contenido.json', '/api/estado', '/api/presentaciones', '/api/notas?p=demo']) {
      assert.equal((await pedir(ruta)).estado, 403, ruta);
    }
    for (const ruta of ['/api/activa', '/api/reiniciar', '/api/notas?p=demo']) {
      assert.equal((await enviar(ruta, {})).estado, 403, ruta);
    }
    for (const ruta of ['/nucleo/votar.html', '/nucleo/js/votar.js', '/nucleo/css/votar.css', '/nucleo/estilos/noche.css', '/nucleo/fuentes/a.woff2', '/api/sala']) {
      assert.equal((await pedir(ruta)).estado, 200, ruta);
    }
    assert.equal((await pedir('/v')).estado, 302);
    assert.equal((await pedir('/nucleo/estilos/truco.css')).estado, 404, 'un enlace no abre lo privado');
  } finally { remota = '127.0.0.1'; }
});

test('desde la IP de la red local, con el socket real', async (t) => {
  const ip = detectarIp();
  if (!ip) return t.skip('sin red local');
  const s = crearServidor({ raiz, ip });
  const p = await escuchar(s, '0.0.0.0');
  try {
    let r;
    try { r = await pedir('/nucleo/boceto.html', { host: ip, p }); } catch { return t.skip('la red no deja conectarse a la propia IP'); }
    assert.equal(r.estado, 403);
    assert.equal((await pedir('/nucleo/boceto.html', { host: ip, p, cabeceras: { host: `localhost:${p}` } })).estado, 403, 'falsear Host no basta');
    assert.equal((await pedir('/nucleo/votar.html', { host: ip, p })).estado, 200);
  } finally { await cerrar(s); }
});

test('Host ajeno (DNS rebinding) y Origin ajeno', async () => {
  assert.equal((await pedir('/api/presentaciones', { cabeceras: { host: 'atacante.example' } })).estado, 403);
  assert.equal((await pedir('/api/presentaciones', { cabeceras: { host: 'localhost.atacante.example' } })).estado, 403);
  assert.equal(esDeLaLaptop('::1', '[::1]:4321'), true);
  assert.equal(esDeLaLaptop('10.0.0.2', 'localhost'), false);
  assert.equal((await enviar('/api/activa', { lamina: null }, { origin: 'http://atacante.example' })).estado, 403);
  assert.equal((await enviar('/api/activa', { lamina: null }, { origin: 'null' })).estado, 403);
  assert.equal((await enviar('/api/activa', { lamina: null }, { origin: `http://127.0.0.1:${puerto}` })).estado, 200);
  assert.equal((await pedir('/api/activa', { metodo: 'POST', cuerpo: '{}', cabeceras: { 'content-type': 'text/plain' } })).estado, 415);
});

test('estado y lista', async () => {
  assert.deepEqual((await pedir('/api/estado')).json, { ok: true, urlVoto: `http://192.168.1.50:${puerto}/v`, ipDetectada: true });
  assert.deepEqual((await pedir('/api/presentaciones')).json, [{ slug: 'demo', titulo: 'Demo', tieneBoceto: false, tieneContenido: true }]);
});

test('votación', async () => {
  const votante = 'abcdef0123456789';
  const clave = 'demo/voto';
  assert.equal((await enviar('/api/voto', { clave, opcion: 0, votante })).estado, 410, 'clave no activa');
  assert.equal((await enviar('/api/activa', { presentacion: 'demo', lamina: 'texto' })).estado, 404);
  assert.equal((await enviar('/api/activa', { presentacion: 'demo', lamina: 'voto' })).estado, 200);
  for (const opcion of [2, -1, 0.5, '0']) assert.equal((await enviar('/api/voto', { clave, opcion, votante })).estado, 400, String(opcion));
  assert.equal((await enviar('/api/voto', { clave, opcion: 0, votante: 'x' })).estado, 400);
  assert.deepEqual((await enviar('/api/voto', { clave, opcion: 1, votante })).json, { ok: true, opcion: 1 });
  const repetido = await enviar('/api/voto', { clave, opcion: 0, votante });
  assert.equal(repetido.estado, 409);
  assert.equal(repetido.json.opcion, 1);
  assert.equal((await enviar('/api/voto', { clave: 'demo/otra', opcion: 0, votante })).estado, 410);
  const { activa } = (await pedir('/api/sala')).json;
  assert.deepEqual([activa.conteos, activa.total, activa.pregunta], [[0, 1], 1, '¿Cuál?']);
  assert.equal((await enviar('/api/voto', 'x'.repeat(5000))).estado, 413);
  assert.equal((await enviar('/api/voto', '{roto')).estado, 400);
  assert.equal((await enviar('/api/voto', 'null')).estado, 400);
  await enviar('/api/reiniciar', { presentacion: 'demo', lamina: 'voto' });
  const despues = (await pedir('/api/sala')).json.activa;
  assert.equal(despues.total, 0);
  assert.notEqual(despues.ronda, activa.ronda);
  await enviar('/api/activa', { lamina: null });
  assert.equal((await pedir('/api/sala')).json.activa, null);
});

test('eventos: entrega la sala al conectar y en cada cambio', async () => {
  const recibido = await new Promise((ok, mal) => {
    let t = '';
    const req = http.get({ host: '127.0.0.1', port: puerto, path: '/api/eventos' }, (res) => {
      res.on('data', (d) => {
        t += d;
        if (t.includes('"activa":null') && !t.includes('demo/voto')) enviar('/api/activa', { presentacion: 'demo', lamina: 'voto' }).catch(mal);
        if (t.includes('demo/voto')) { req.destroy(); ok(t); }
      });
    });
    req.on('error', () => {});
  });
  assert.match(recibido, /event: sala\ndata: /);
});

test('las notas se mezclan por sección sin pisarse', async () => {
  const url = '/api/notas?p=demo';
  assert.equal((await pedir(url)).json.boceto.estado, 'borrador');
  await enviar(url, { seccion: 'boceto', datos: { general: 'hola', etapas: { apertura: 'e' }, laminas: { portada: { decision: 'va' } }, basura: 1 } });
  await enviar(url, { seccion: 'presentacion', datos: { laminas: { portada: { nota: 'en vivo', decision: 'quitar' } } } });
  await enviar(url, { seccion: 'boceto', datos: { laminas: { portada: { nota: 'n' }, dos: { decision: 'quitar' } }, estado: 'enviado' } });
  let n = (await pedir(url)).json;
  assert.deepEqual(n.boceto.laminas, { portada: { decision: 'va', nota: 'n' }, dos: { decision: 'quitar', nota: '' } });
  assert.equal(n.boceto.general, 'hola');
  assert.equal(n.boceto.estado, 'enviado');
  assert.ok(Date.parse(n.boceto.enviado));
  assert.deepEqual(n.presentacion.laminas, { portada: { nota: 'en vivo' } });
  assert.equal('basura' in n.boceto, false);
  await enviar(url, { seccion: 'boceto', datos: { general: 'otra' } });
  n = (await pedir(url)).json;
  assert.equal(n.boceto.estado, 'borrador');
  assert.ok(n.boceto.enviado, 'conserva la fecha del último envío');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(raiz, 'presentaciones/demo/notas.json'), 'utf8')), n);
  assert.deepEqual(fs.readdirSync(path.join(raiz, 'presentaciones/demo')).sort(), ['contenido.json', 'notas.json']);
});

test('notas: entradas malas', async () => {
  const url = '/api/notas?p=demo';
  for (const datos of [{ laminas: { '../x': { nota: '' } } }, { laminas: { __proto: 1 } }, { general: 'x'.repeat(4001) }, { laminas: { a: { decision: 'otra' } } }]) {
    assert.equal((await enviar(url, { seccion: 'boceto', datos })).estado, 400);
  }
  assert.equal((await enviar(url, { seccion: 'boceto', datos: { laminas: { constructor: { nota: 'a' } } } })).estado, 200);
  assert.equal((await enviar(url, { seccion: 'otra', datos: {} })).estado, 400);
  assert.equal((await enviar(url, '{roto')).estado, 400);
  assert.equal((await enviar(url, 'x'.repeat(300 * 1024))).estado, 413);
  for (const p of ['..', '%2e%2e', 'Mayus', '', 'a/b']) assert.equal((await pedir(`/api/notas?p=${p}`)).estado, 400, p);
  assert.equal((await pedir('/api/notas?p=no-existe')).estado, 404);
  escribir('presentaciones/demo/notas.json', '{roto');
  assert.equal((await enviar(url, { seccion: 'boceto', datos: { general: 'x' } })).estado, 409);
  assert.equal(fs.readFileSync(path.join(raiz, 'presentaciones/demo/notas.json'), 'utf8'), '{roto');
});
