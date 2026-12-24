// Servidor local sin dependencias: sirve el repo, guarda comentarios y cuenta votos.
// Uso: node servidor.mjs [--puerto 4321] [--ip 192.168.x.x] [--solo-local]
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;
const VOTANTE = /^[a-zA-Z0-9-]{8,64}$/;
const CARPETAS = new Set(['nucleo', 'modelos', 'presentaciones', 'galeria']);
const ESTILOS = ['', 'noche', 'papel', 'pizarra', 'propio'];
const DECISIONES = ['', 'va', 'cambiar', 'quitar'];
const MAX_VOTANTES = 5000;
const MAX_SSE = 500;

const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.gif': 'image/gif', '.mp4': 'video/mp4', '.webm': 'video/webm', '.glb': 'model/gltf-binary',
  '.txt': 'text/plain; charset=utf-8',
};

// Lo único que puede pedir un celular de la red. Todo lo demás es solo para la laptop.
const PUBLICAS_GET = [
  /^\/v$/, /^\/nucleo\/votar\.html$/, /^\/nucleo\/css\/votar\.css$/, /^\/nucleo\/js\/votar\.js$/,
  /^\/nucleo\/estilos\/[A-Za-z0-9_-]+\.css$/, /^\/nucleo\/fuentes\/[A-Za-z0-9_][A-Za-z0-9._-]*$/,
  /^\/api\/sala$/, /^\/api\/eventos$/,
];

export function esPublica(metodo, ruta) {
  if (metodo === 'POST') return ruta === '/api/voto';
  if (metodo !== 'GET' && metodo !== 'HEAD') return false;
  return PUBLICAS_GET.some((r) => r.test(ruta));
}

export function esDeLaLaptop(direccion, host) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(direccion)
    && /^(localhost|127\.0\.0\.1|\[::1\])(:\d{1,5})?$/i.test(host ?? '');
}

/** Ruta decodificada y sin trucos, o null. Se valida una vez y es la misma que luego se sirve. */
export function rutaLimpia(url) {
  let ruta;
  try { ruta = decodeURIComponent(String(url).split('?')[0]); } catch { return null; }
  if (!ruta.startsWith('/') || /[\0\\]/.test(ruta) || ruta.includes('//')) return null;
  if (ruta.split('/').some((s) => s === '.' || s === '..')) return null;
  return ruta;
}

export function detectarIp(interfaces = os.networkInterfaces()) {
  const candidatas = [];
  for (const [nombre, lista] of Object.entries(interfaces)) {
    for (const i of lista ?? []) {
      if (i.internal || (i.family !== 'IPv4' && i.family !== 4) || i.address.startsWith('169.254.')) continue;
      let peso = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address) ? 2 : 0;
      if (/^(en|eth|wl|wi-?fi|ethernet)/i.test(nombre)) peso += 4;
      candidatas.push({ peso, ip: i.address });
    }
  }
  candidatas.sort((a, b) => b.peso - a.peso);
  return candidatas[0]?.ip ?? null;
}

class Fallo extends Error {
  constructor(estado, mensaje, extra) { super(mensaje); this.estado = estado; this.extra = extra; }
}

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const texto = (v, campo) => {
  if (typeof v !== 'string' || v.length > 4000) throw new Fallo(400, `«${campo}» tiene que ser un texto de 4000 caracteres como máximo.`);
  return v;
};

export function notasVacias() {
  return {
    version: 1,
    boceto: { estado: 'borrador', enviado: null, estilo: '', general: '', etapas: {}, laminas: {} },
    presentacion: { estado: 'borrador', enviado: null, general: '', laminas: {} },
  };
}

/** Mezcla los cambios de una sección sin tocar la otra. Lo que no se conoce se descarta. */
export function mezclarNotas(actual, seccion, datos, ahora = new Date()) {
  if (!['boceto', 'presentacion'].includes(seccion) || !esObjeto(datos)) {
    throw new Fallo(400, 'El cuerpo tiene que ser { "seccion": "boceto" o "presentacion", "datos": { … } }.');
  }
  const base = notasVacias();
  const notas = {
    version: 1,
    boceto: { ...base.boceto, ...actual?.boceto },
    presentacion: { ...base.presentacion, ...actual?.presentacion },
  };
  const s = notas[seccion];
  const esBoceto = seccion === 'boceto';

  if (datos.general !== undefined) s.general = texto(datos.general, 'general');
  if (esBoceto && datos.estilo !== undefined) {
    if (!ESTILOS.includes(datos.estilo)) throw new Fallo(400, 'Estilo desconocido.');
    s.estilo = datos.estilo;
  }
  const porId = (campo, aplicar) => {
    if (datos[campo] === undefined) return;
    if (!esObjeto(datos[campo])) throw new Fallo(400, `«${campo}» tiene que ser un objeto.`);
    const salida = { ...s[campo] };
    for (const [id, valor] of Object.entries(datos[campo])) {
      if (!SLUG.test(id)) throw new Fallo(400, `Id inválido en «${campo}».`);
      salida[id] = aplicar(Object.hasOwn(salida, id) ? salida[id] : undefined, valor);
    }
    if (Object.keys(salida).length > 500) throw new Fallo(400, `Demasiados elementos en «${campo}».`);
    s[campo] = salida;
  };
  if (esBoceto) porId('etapas', (_, v) => texto(v, 'etapas'));
  porId('laminas', (previo, v) => {
    if (!esObjeto(v)) throw new Fallo(400, 'Cada lámina tiene que ser un objeto.');
    const l = esBoceto ? { decision: '', nota: '', ...previo } : { nota: '', ...previo };
    if (v.nota !== undefined) l.nota = texto(v.nota, 'nota');
    if (esBoceto && v.decision !== undefined) {
      if (!DECISIONES.includes(v.decision)) throw new Fallo(400, 'Decisión desconocida.');
      l.decision = v.decision;
    }
    return l;
  });

  // La fecha la pone el servidor; cualquier cambio posterior al envío devuelve a borrador.
  if (datos.estado !== undefined && !['borrador', 'enviado'].includes(datos.estado)) throw new Fallo(400, 'Estado desconocido.');
  s.estado = datos.estado === 'enviado' ? 'enviado' : 'borrador';
  if (datos.estado === 'enviado') s.enviado = ahora.toISOString();
  return notas;
}

function leerJson(archivo) {
  return JSON.parse(fs.readFileSync(archivo, 'utf8'));
}

function dentro(base, destino) {
  const rel = path.relative(base, destino);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Ruta real de un archivo dentro de `base` (ni enlaces que escapen ni ocultos), o null. */
function resolverEn(base, partes) {
  try {
    const baseReal = fs.realpathSync(base);
    const real = fs.realpathSync(path.resolve(base, ...partes));
    if (!dentro(baseReal, real) || path.relative(baseReal, real).split(path.sep).some((s) => s.startsWith('.'))) return null;
    return fs.statSync(real).isFile() ? real : null;
  } catch { return null; }
}

export function crearServidor({
  raiz = path.dirname(fileURLToPath(import.meta.url)),
  ip,
  soloLocal = false,
  direccionRemota = (req) => req.socket.remoteAddress,
} = {}) {
  raiz = path.resolve(raiz);
  const ipLan = soloLocal ? null : (ip ?? detectarIp());
  const votos = new Map(); // clave → { firma, ronda, conteos, votantes }
  const clientes = new Set();
  let activa = null; // { clave, pregunta, opciones }
  let temporizador = null;
  let ultimoEnvio = 0;
  let contador = 0;

  const sala = () => {
    if (!activa) return { activa: null };
    const v = votos.get(activa.clave);
    return { activa: { ...activa, ronda: v.ronda, conteos: [...v.conteos], total: v.votantes.size } };
  };
  const evento = () => `event: sala\ndata: ${JSON.stringify(sala())}\n\n`;
  const difundir = () => {
    if (temporizador) return;
    temporizador = setTimeout(() => {
      temporizador = null;
      ultimoEnvio = Date.now();
      const e = evento();
      for (const c of clientes) c.write(e);
    }, Math.max(0, 100 - (Date.now() - ultimoEnvio)));
  };
  const latido = setInterval(() => { for (const c of clientes) c.write(': latido\n\n'); }, 20000);
  latido.unref();

  const nuevaUrna = (opciones) => ({
    firma: JSON.stringify(opciones), ronda: randomUUID().slice(0, 8),
    conteos: opciones.map(() => 0), votantes: new Map(),
  });

  const json = (res, estado, cuerpo) => {
    res.writeHead(estado, { 'Content-Type': TIPOS['.json'] });
    res.end(JSON.stringify(cuerpo));
  };

  const leerCuerpo = (req, maximo) => new Promise((ok, mal) => {
    const trozos = [];
    let total = 0;
    let excedido = false;
    req.on('data', (t) => {
      total += t.length;
      if (total > maximo) {
        excedido = true;
        trozos.length = 0;
        mal(new Fallo(413, 'El envío es demasiado grande.'));
      } else if (!excedido) trozos.push(t);
    });
    req.on('end', () => {
      if (excedido) return;
      try {
        const v = JSON.parse(Buffer.concat(trozos).toString('utf8'));
        if (!esObjeto(v)) throw new Error('no es un objeto');
        ok(v);
      } catch { mal(new Fallo(400, 'El cuerpo no es un objeto JSON válido.')); }
    });
    req.on('error', mal);
  });

  const carpetaDe = (slug) => {
    if (typeof slug !== 'string' || !SLUG.test(slug)) throw new Fallo(400, 'El nombre de la presentación no es válido.');
    const base = path.join(raiz, 'presentaciones');
    try {
      const real = fs.realpathSync(path.join(base, slug));
      if (dentro(fs.realpathSync(base), real) && fs.statSync(real).isDirectory()) return real;
    } catch { /* cae al 404 */ }
    throw new Fallo(404, 'No existe esa presentación.');
  };

  const leerNotas = (carpeta) => {
    const archivo = path.join(carpeta, 'notas.json');
    if (!fs.existsSync(archivo)) return notasVacias();
    try {
      const n = leerJson(archivo);
      if (!esObjeto(n)) throw new Error('forma');
      return n;
    } catch {
      // No se sobrescribe: ahí puede haber comentarios que se quieren recuperar.
      throw new Fallo(409, 'notas.json está dañado. Corrígelo o renómbralo antes de seguir.');
    }
  };

  const listar = () => {
    const base = path.join(raiz, 'presentaciones');
    if (!fs.existsSync(base)) return [];
    return fs.readdirSync(base, { withFileTypes: true })
      .filter((d) => d.isDirectory() && SLUG.test(d.name))
      .map((d) => {
        const boceto = path.join(base, d.name, 'boceto.json');
        const contenido = path.join(base, d.name, 'contenido.json');
        let titulo;
        for (const f of [contenido, boceto]) {
          try { titulo ||= leerJson(f).titulo; } catch { /* se usa el slug */ }
        }
        return {
          slug: d.name, titulo: typeof titulo === 'string' && titulo ? titulo : d.name,
          tieneBoceto: fs.existsSync(boceto), tieneContenido: fs.existsSync(contenido),
        };
      })
      .sort((a, b) => a.slug.localeCompare(b.slug));
  };

  async function api(req, res, ruta, consulta, puerto) {
    const esGet = req.method === 'GET';
    const esPost = req.method === 'POST';
    let cuerpo;
    if (esPost) {
      if (!/^application\/json\s*(;|$)/i.test(req.headers['content-type'] ?? '')) throw new Fallo(415, 'Usa content-type: application/json.');
      const origen = req.headers.origin;
      if (origen !== undefined) {
        let anfitrion = null;
        try { anfitrion = new URL(origen).host; } catch { /* origen "null" o roto */ }
        if (anfitrion !== String(req.headers.host).toLowerCase()) throw new Fallo(403, 'Origen no permitido.');
      }
      cuerpo = await leerCuerpo(req, ruta === '/api/notas' ? 256 * 1024 : 1024);
    }

    if (ruta === '/api/estado' && esGet) {
      return json(res, 200, { ok: true, urlVoto: `http://${ipLan ?? 'localhost'}:${puerto}/v`, ipDetectada: Boolean(ipLan) });
    }
    if (ruta === '/api/presentaciones' && esGet) return json(res, 200, listar());
    if (ruta === '/api/sala' && esGet) return json(res, 200, sala());

    if (ruta === '/api/eventos' && esGet) {
      if (clientes.size >= MAX_SSE) throw new Fallo(503, 'Hay demasiadas conexiones abiertas.');
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', Connection: 'keep-alive' });
      res.write(`retry: 2000\n\n${evento()}`);
      clientes.add(res);
      res.on('close', () => clientes.delete(res));
      return;
    }

    if (ruta === '/api/activa' && esPost) {
      if (cuerpo.lamina === null) {
        activa = null;
      } else {
        const carpeta = carpetaDe(cuerpo.presentacion);
        let contenido;
        try { contenido = leerJson(path.join(carpeta, 'contenido.json')); } catch { throw new Fallo(404, 'No se pudo leer contenido.json.'); }
        const l = contenido?.laminas?.find?.((x) => x?.id === cuerpo.lamina);
        if (!l || l.tipo !== 'encuesta' || typeof cuerpo.lamina !== 'string' || !SLUG.test(cuerpo.lamina)
          || typeof l.pregunta !== 'string' || !Array.isArray(l.opciones) || l.opciones.length < 2 || l.opciones.length > 6) {
          throw new Fallo(404, 'Esa lámina no es una encuesta válida.');
        }
        const opciones = l.opciones.map(String);
        const clave = `${cuerpo.presentacion}/${cuerpo.lamina}`;
        if (votos.get(clave)?.firma !== JSON.stringify(opciones)) votos.set(clave, nuevaUrna(opciones));
        activa = { clave, pregunta: l.pregunta, opciones };
      }
      difundir();
      return json(res, 200, { ok: true, ...sala() });
    }

    if (ruta === '/api/reiniciar' && esPost) {
      const { presentacion, lamina } = cuerpo;
      if (!SLUG.test(presentacion ?? '') || !SLUG.test(lamina ?? '')) throw new Fallo(400, 'Faltan presentación o lámina válidas.');
      const clave = `${presentacion}/${lamina}`;
      if (activa?.clave === clave) votos.set(clave, nuevaUrna(activa.opciones));
      else votos.delete(clave);
      difundir();
      return json(res, 200, { ok: true });
    }

    if (ruta === '/api/voto' && esPost) {
      const { clave, opcion, votante } = cuerpo;
      if (typeof clave !== 'string' || !Number.isInteger(opcion) || typeof votante !== 'string' || !VOTANTE.test(votante)) {
        throw new Fallo(400, 'Voto inválido.');
      }
      if (!activa || activa.clave !== clave) throw new Fallo(410, 'Esa pregunta no está abierta.');
      if (opcion < 0 || opcion >= activa.opciones.length) throw new Fallo(400, 'Esa opción no existe.');
      const urna = votos.get(clave);
      if (urna.votantes.has(votante)) throw new Fallo(409, 'Ya votaste en esta pregunta.', { opcion: urna.votantes.get(votante) });
      if (urna.votantes.size >= MAX_VOTANTES) throw new Fallo(503, 'La encuesta está llena.');
      urna.votantes.set(votante, opcion);
      urna.conteos[opcion] += 1;
      difundir();
      return json(res, 200, { ok: true, opcion });
    }

    if (ruta === '/api/notas' && (esGet || esPost)) {
      const carpeta = carpetaDe(consulta.get('p'));
      if (esGet) return json(res, 200, leerNotas(carpeta));
      const notas = mezclarNotas(leerNotas(carpeta), cuerpo.seccion, cuerpo.datos);
      const salida = `${JSON.stringify(notas, null, 2)}\n`;
      if (Buffer.byteLength(salida) > 256 * 1024) throw new Fallo(413, 'Las notas superan 256 KB.');
      const temporal = path.join(carpeta, `notas.json.tmp-${process.pid}-${++contador}`);
      fs.writeFileSync(temporal, salida);
      fs.renameSync(temporal, path.join(carpeta, 'notas.json'));
      return json(res, 200, { ok: true, notas });
    }

    throw new Fallo(404, 'No existe.');
  }

  function estatico(req, res, ruta) {
    const partes = ruta.slice(1).split('/');
    if (!CARPETAS.has(partes[0]) || partes.some((s) => s === '' || s.startsWith('.'))) throw new Fallo(404, 'No existe.');
    // Para lo público, el archivo real no puede salir de su propia subcarpeta.
    const corte = esPublica('GET', ruta) ? partes.length - 1 : 1;
    const base = path.join(raiz, ...partes.slice(0, corte));
    const archivo = resolverEn(base, partes.slice(corte));
    if (!archivo) throw new Fallo(404, 'No existe.');

    const tipo = TIPOS[path.extname(archivo).toLowerCase()] ?? 'application/octet-stream';
    const tam = fs.statSync(archivo).size;
    let inicio = 0;
    let fin = tam - 1;
    let estado = 200;
    const cabeceras = { 'Content-Type': tipo, 'Accept-Ranges': 'bytes' };
    const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    if (rango && (rango[1] || rango[2])) {
      if (rango[1]) {
        inicio = Number(rango[1]);
        if (rango[2]) fin = Math.min(fin, Number(rango[2]));
      } else inicio = Math.max(0, tam - Number(rango[2]));
      if (inicio > fin) {
        res.writeHead(416, { 'Content-Range': `bytes */${tam}` });
        return res.end();
      }
      estado = 206;
      cabeceras['Content-Range'] = `bytes ${inicio}-${fin}/${tam}`;
    }
    cabeceras['Content-Length'] = tam === 0 ? 0 : fin - inicio + 1;
    res.writeHead(estado, cabeceras);
    if (req.method === 'HEAD' || tam === 0) return res.end();
    fs.createReadStream(archivo, { start: inicio, end: fin }).on('error', () => res.destroy()).pipe(res);
  }

  async function atender(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const ruta = rutaLimpia(req.url);
    if (ruta === null) throw new Fallo(400, 'Dirección no válida.');
    if (!esPublica(req.method, ruta) && !esDeLaLaptop(direccionRemota(req), req.headers.host)) {
      throw new Fallo(403, 'Esto solo se puede abrir desde la laptop, en http://localhost.');
    }
    const i = req.url.indexOf('?');
    const consulta = new URLSearchParams(i < 0 ? '' : req.url.slice(i + 1));
    if (ruta.startsWith('/api/')) return api(req, res, ruta, consulta, req.socket.localPort);
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Fallo(405, 'Método no permitido.');

    let destino = null;
    if (ruta === '/') destino = '/nucleo/inicio.html';
    else if (ruta === '/v') destino = '/nucleo/votar.html';
    else {
      const atajo = /^\/(boceto|p)\/([^/]+)$/.exec(ruta);
      if (atajo && SLUG.test(atajo[2])) destino = `/nucleo/${atajo[1] === 'p' ? 'presentacion' : 'boceto'}.html?p=${atajo[2]}`;
    }
    if (destino) {
      res.writeHead(302, { Location: destino });
      return res.end();
    }
    return estatico(req, res, ruta);
  }

  const servidor = http.createServer((req, res) => {
    atender(req, res).catch((e) => {
      const estado = e instanceof Fallo ? e.estado : 500;
      if (estado === 500) console.error(e);
      if (res.headersSent) return res.destroy();
      // Si quedó cuerpo sin leer, la conexión no se reutiliza.
      if (!req.complete) { res.setHeader('Connection', 'close'); req.resume(); }
      json(res, estado, { error: estado === 500 ? 'Error del servidor.' : e.message, ...e.extra });
    });
  });
  servidor.on('close', () => { clearInterval(latido); clearTimeout(temporizador); });
  return servidor;
}

async function arrancar(args) {
  const valor = (nombre) => {
    const i = args.indexOf(nombre);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const puerto = Number(valor('--puerto') ?? 4321);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) throw new Error('El puerto no es válido.');
  const soloLocal = args.includes('--solo-local');
  const ip = soloLocal ? undefined : (valor('--ip') ?? detectarIp() ?? undefined);
  const servidor = crearServidor({ ip, soloLocal });
  for (let p = puerto; p <= Math.min(puerto + 10, 65535); p++) {
    try {
      await new Promise((ok, mal) => {
        const fallo = (e) => mal(e);
        servidor.once('error', fallo);
        servidor.listen(p, soloLocal ? '127.0.0.1' : '0.0.0.0', () => { servidor.off('error', fallo); ok(); });
      });
      console.log(`Abre en esta laptop:  http://localhost:${p}`);
      if (soloLocal) console.log('Modo solo local: los celulares no pueden votar.');
      else if (ip) console.log(`Para votar (celular): http://${ip}:${p}/v  (misma red wifi)`);
      else console.log('No encontré la IP de tu red. Vuelve a arrancar con --ip 192.168.x.x para que voten desde el celular.');
      console.log('Para cerrar: Ctrl + C');
      return;
    } catch (e) {
      if (e.code !== 'EADDRINUSE') throw e;
      console.log(`El puerto ${p} está ocupado.`);
    }
  }
  throw new Error('No encontré un puerto libre. Usa --puerto con otro número.');
}

const directo = process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
if (directo) arrancar(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exit(1); });
