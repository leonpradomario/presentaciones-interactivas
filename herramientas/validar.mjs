// Comprueba boceto.json y contenido.json de una presentación.
// Uso: node herramientas/validar.mjs <slug>   (sale con 1 si hay errores; los avisos no detienen)
import fs from 'node:fs';
import module from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SLUG = /^[a-z0-9][a-z0-9-]{0,60}$/;
const TIPOS = ['portada', 'texto', 'pasos', 'datos', 'imagen', 'modelo3d', 'encuesta', 'cierre'];
const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const lleno = (v) => typeof v === 'string' && v.trim() !== '';

/* ---------- Carga de modelos: «three» no existe en node_modules, se apunta al vendorizado ---------- */

let ganchos; // promesa: true si se pudo instalar el resolvedor
function instalarResolvedor() {
  ganchos ??= (async () => {
    const vendor = pathToFileURL(path.join(REPO, 'nucleo/vendor/three/')).href;
    if (typeof module.registerHooks === 'function') {
      module.registerHooks({
        resolve(especificador, contexto, siguiente) {
          if (especificador === 'three') return { url: `${vendor}three.module.js`, format: 'module', shortCircuit: true };
          if (especificador.startsWith('three/addons/')) return { url: `${vendor}addons/${especificador.slice(13)}`, format: 'module', shortCircuit: true };
          const r = siguiente(especificador, contexto);
          return /\/(vendor\/three|modelos)\/[^?]*\.js(\?|$)/.test(r.url) ? { ...r, format: 'module' } : r;
        },
      });
      return true;
    }
    if (typeof module.register === 'function') {
      const gancho = `const v=${JSON.stringify(vendor)};
export async function resolve(e,c,n){
  if(e==='three')return{url:v+'three.module.js',format:'module',shortCircuit:true};
  if(e.startsWith('three/addons/'))return{url:v+'addons/'+e.slice(13),format:'module',shortCircuit:true};
  const r=await n(e,c);
  return /\\/(vendor\\/three|modelos)\\/[^?]*\\.js(\\?|$)/.test(r.url)?{...r,format:'module'}:r;
}`;
      module.register(`data:text/javascript,${encodeURIComponent(gancho)}`);
      return true;
    }
    return false;
  })();
  return ganchos;
}

/** Problemas de un modelo que se pueden medir sin mirarlo. */
function medirModelo(THREE, { grupo, piezas }) {
  const avisos = [];
  for (const p of piezas) {
    if (!Array.isArray(p.desarmada) || p.desarmada.length !== 3 || !p.desarmada.every(Number.isFinite)) avisos.push(`la pieza «${p.nombre}» necesita «desarmada» con tres números`);
    if (!lleno(p.detalle)) avisos.push(`la pieza «${p.nombre}» no tiene «detalle»`);
    else if (p.detalle.length > 90) avisos.push(`el detalle de «${p.nombre}» pasa de 90 caracteres`);
  }
  if (piezas.length > 12) avisos.push(`tiene ${piezas.length} piezas; con más de 10 las etiquetas se amontonan`);
  const caja = new THREE.Box3().setFromObject(grupo);
  if (caja.isEmpty()) return avisos;
  const radio = Math.max(Math.abs(caja.min.x), Math.abs(caja.max.x), Math.abs(caja.min.z), Math.abs(caja.max.z));
  if (Math.abs(caja.min.y) > 0.05) avisos.push(`su base está en y = ${caja.min.y.toFixed(2)} y tiene que apoyarse en 0`);
  if (radio > 1.8 || caja.max.y > 2.6) avisos.push(`mide ${radio.toFixed(1)} de radio y ${caja.max.y.toFixed(1)} de alto; apunta a 1,5 y 2,2`);
  return avisos;
}

async function cargarModelo(archivo) {
  if (!(await instalarResolvedor())) throw new Error('esta versión de Node no permite resolver «three»');
  const vendor = path.join(REPO, 'nucleo/vendor/three');
  const THREE = await import(pathToFileURL(path.join(vendor, 'three.module.js')).href);
  const { RoundedBoxGeometry } = await import(pathToFileURL(path.join(vendor, 'addons/geometries/RoundedBoxGeometry.js')).href);
  const modelo = await import(`${pathToFileURL(archivo).href}?m=${fs.statSync(archivo).mtimeMs}`);
  const colores = Object.fromEntries(['fondo', 'texto', 'acento', 'acento2', 'linea'].map((n) => [n, new THREE.Color(0x888888)]));
  const creado = modelo.crear({ THREE, RoundedBoxGeometry, colores });
  return { piezas: creado.piezas.map((p) => p.nombre), avisos: medirModelo(THREE, creado) };
}

/* ---------- Contraste ---------- */

function color(valor) {
  const v = valor.trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  }
  m = /^rgb\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*\)$/i.exec(v);
  return m ? m.slice(1).map(Number) : null;
}

export function contraste(a, b) {
  const luz = (c) => {
    const [r, g, bb] = c.map((x) => {
      const s = x / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bb;
  };
  const [alta, baja] = [luz(a), luz(b)].sort((x, y) => y - x);
  return (alta + 0.05) / (baja + 0.05);
}

function revisarEstilo(css, error, aviso) {
  const vars = {};
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) vars[m[1]] = m[2].trim();
  for (const n of ['--linea', '--fondo-2', '--acento-2', '--aviso', '--titulo-fuente', '--texto-fuente']) {
    if (!vars[n]) aviso(`estilo.css: falta la variable ${n}.`);
  }
  for (const [frente, fondo, minimo] of [['--texto', '--fondo', 7], ['--texto-2', '--fondo', 4.5], ['--sobre-acento', '--acento', 4.5]]) {
    if (!vars[frente] || !vars[fondo]) { error(`estilo.css: faltan ${frente} o ${fondo}.`); continue; }
    const a = color(vars[frente]);
    const b = color(vars[fondo]);
    if (!a || !b) { aviso(`estilo.css: no pude medir ${frente} sobre ${fondo}; escribe los colores en hexadecimal.`); continue; }
    const r = contraste(a, b);
    if (r < minimo) error(`estilo.css: ${frente} sobre ${fondo} da ${r.toFixed(2)}:1 y necesita ${minimo}:1.`);
  }
}

/* ---------- Validación ---------- */

export async function validar(slug, { raiz = REPO } = {}) {
  const errores = [];
  const avisos = [];
  const error = (m) => errores.push(m);
  const aviso = (m) => avisos.push(m);
  const fin = () => ({ errores, avisos });

  if (!SLUG.test(slug ?? '')) { error('El slug no es válido.'); return fin(); }
  const carpeta = path.join(raiz, 'presentaciones', slug);
  if (!fs.existsSync(carpeta)) { error(`No existe presentaciones/${slug}/.`); return fin(); }

  const leer = (nombre) => {
    const archivo = path.join(carpeta, nombre);
    if (!fs.existsSync(archivo)) return null;
    try {
      const v = JSON.parse(fs.readFileSync(archivo, 'utf8'));
      if (!esObjeto(v)) throw new Error('tiene que ser un objeto');
      return v;
    } catch (e) { error(`${nombre}: JSON inválido (${e.message}).`); return null; }
  };

  const exigir = (obj, campos, donde) => {
    for (const c of campos) if (!lleno(obj[c])) error(`${donde}: falta «${c}» (texto).`);
  };
  const lista = (v, donde, min = 0, max = Infinity) => {
    if (!Array.isArray(v) || v.length < min || v.length > max) {
      const limite = !min ? '' : max === Infinity ? ` con al menos ${min} elemento` : ` de ${min} a ${max} elementos`;
      error(`${donde}: tiene que ser una lista${limite}.`);
      return [];
    }
    return v;
  };
  const idUnico = (id, vistos, donde) => {
    if (typeof id !== 'string' || !SLUG.test(id)) error(`${donde}: id ausente o inválido (minúsculas, números y guiones).`);
    else if (vistos.has(id)) error(`${donde}: el id «${id}» está repetido.`);
    else vistos.add(id);
  };
  const largo = (v, maximo, donde) => {
    if (typeof v === 'string' && v.length > maximo) aviso(`${donde}: ${v.length} caracteres; con más de ${maximo} no se lee desde el fondo.`);
  };

  let idsBoceto = null;
  const boceto = leer('boceto.json');
  if (boceto) {
    const b = 'boceto.json';
    exigir(boceto, ['titulo', 'publico', 'idea'], b);
    if (!(typeof boceto.minutos === 'number' && boceto.minutos > 0)) error(`${b}: «minutos» tiene que ser un número mayor que 0.`);
    if (!esObjeto(boceto.estilo) || !['noche', 'papel', 'pizarra', 'propio'].includes(boceto.estilo.recomendado)) error(`${b}: estilo.recomendado tiene que ser noche, papel, pizarra o propio.`);
    else if (!lleno(boceto.estilo.motivo)) error(`${b}: falta estilo.motivo.`);
    const fuentes = new Set();
    for (const f of lista(boceto.fuentes ?? [], `${b}: fuentes`)) {
      if (!esObjeto(f)) { error(`${b}: cada fuente tiene que ser un objeto.`); continue; }
      idUnico(f.id, fuentes, `${b}: fuentes`);
      exigir(f, ['titulo', 'donde'], `${b}: fuente «${f.id}»`);
    }
    for (const p of lista(boceto.preguntas ?? [], `${b}: preguntas`)) if (!lleno(p)) error(`${b}: cada pregunta tiene que ser un texto.`);
    const etapas = new Set();
    const laminas = new Set();
    let segundos = 0;
    for (const e of lista(boceto.etapas, `${b}: etapas`, 1)) {
      if (!esObjeto(e)) { error(`${b}: cada etapa tiene que ser un objeto.`); continue; }
      idUnico(e.id, etapas, `${b}: etapas`);
      exigir(e, ['nombre', 'proposito'], `${b}: etapa «${e.id}»`);
      for (const l of lista(e.laminas, `${b}: etapa «${e.id}», láminas`, 1)) {
        if (!esObjeto(l)) { error(`${b}: cada lámina tiene que ser un objeto.`); continue; }
        const d = `${b}: lámina «${l.id}»`;
        idUnico(l.id, laminas, d);
        if (!TIPOS.includes(l.tipo)) error(`${d}: tipo «${l.tipo}» desconocido.`);
        exigir(l, ['titulo', 'mensaje', 'propuesta'], d);
        for (const c of lista(l.contenido, `${d}, contenido`)) {
          if (typeof c !== 'string') error(`${d}: cada línea de contenido tiene que ser texto.`);
          largo(c, 220, `${d}, contenido`);
        }
        if (l.tipo === 'encuesta' && l.segundos < 60) aviso(`${d}: una encuesta necesita al menos 60 segundos.`);
        if (typeof l.segundos === 'number' && l.segundos > 0) segundos += l.segundos;
        else error(`${d}: «segundos» tiene que ser un número mayor que 0.`);
        for (const f of lista(l.fuentes ?? [], `${d}, fuentes`)) if (!fuentes.has(f)) error(`${d}: la fuente «${f}» no está en «fuentes».`);
        if (l.falta !== undefined && typeof l.falta !== 'string') error(`${d}: «falta» tiene que ser texto.`);
        largo(l.titulo, 70, `${d}, título`);
      }
    }
    const uso = segundos / (boceto.minutos * 60);
    if (uso > 0.9 || uso < 0.6) {
      aviso(`${b}: las láminas suman ${Math.round(segundos / 6) / 10} min de ${boceto.minutos}; apunta a entre 60 % y 90 %.`);
    }
    idsBoceto = laminas;
  }

  const contenido = leer('contenido.json');
  if (contenido) {
    const c = 'contenido.json';
    exigir(contenido, ['titulo'], c);
    if (contenido.autor !== undefined && typeof contenido.autor !== 'string') error(`${c}: «autor» tiene que ser texto.`);
    if (!['noche', 'papel', 'pizarra', 'propio'].includes(contenido.estilo)) error(`${c}: «estilo» tiene que ser noche, papel, pizarra o propio.`);
    if (contenido.estilo === 'propio' && !fs.existsSync(path.join(carpeta, 'estilo.css'))) error(`${c}: el estilo es «propio» pero falta estilo.css.`);

    const revisarModelo = async (l, d) => {
      if (typeof l.modelo !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(l.modelo)) {
        return error(`${d}: «modelo» es el nombre de un módulo de modelos/, sin ruta ni «.js».`);
      }
      const archivo = path.join(raiz, 'modelos', `${l.modelo}.js`);
      if (!fs.existsSync(archivo)) return error(`${d}: no existe modelos/${l.modelo}.js.`);
      const recorrido = l.recorrido === undefined ? [] : lista(l.recorrido, `${d}, recorrido`);
      let piezas;
      try {
        const modelo = await cargarModelo(archivo);
        piezas = modelo.piezas;
        for (const m of modelo.avisos) if (!avisos.includes(`modelos/${l.modelo}.js: ${m}.`)) aviso(`modelos/${l.modelo}.js: ${m}.`);
      } catch (e) {
        if (e instanceof SyntaxError) return error(`modelos/${l.modelo}.js: error de sintaxis (${e.message}).`);
        return aviso(`${d}: no pude cargar modelos/${l.modelo}.js para comprobar sus piezas (${e.message}).`);
      }
      for (const n of recorrido) if (!piezas.includes(n)) error(`${d}: el recorrido nombra «${n}», que no es una pieza de ${l.modelo}.`);
    };

    const revisarMedio = (archivo, d) => {
      if (!lleno(archivo)) return error(`${d}: falta «archivo».`);
      const base = path.join(carpeta, 'medios');
      const destino = path.resolve(base, archivo);
      if (path.isAbsolute(archivo) || /^[a-z]+:/i.test(archivo) || !destino.startsWith(base + path.sep)) return error(`${d}: «${archivo}» tiene que estar dentro de medios/.`);
      if (archivo.startsWith('medios/')) return error(`${d}: escribe solo el nombre dentro de medios/ (sin «medios/»).`);
      if (!fs.existsSync(destino)) return error(`${d}: no existe medios/${archivo}.`);
      if (!fs.realpathSync(destino).startsWith(fs.realpathSync(base) + path.sep)) return error(`${d}: «${archivo}» apunta fuera de medios/.`);
      if (!/\.(png|jpe?g|webp|svg|gif|mp4|webm)$/i.test(archivo)) error(`${d}: formato no admitido (png, jpg, webp, svg, gif, mp4, webm).`);
    };

    const ids = new Set();
    let n = 0;
    for (const l of lista(contenido.laminas, `${c}: laminas`, 1)) {
      n += 1;
      if (!esObjeto(l)) { error(`${c}: la lámina ${n} tiene que ser un objeto.`); continue; }
      const d = `${c}: lámina «${l.id ?? n}»`;
      idUnico(l.id, ids, d);
      for (const k of ['apoyo', 'fuente', 'titulo', 'bajada']) if (l[k] !== undefined && typeof l[k] !== 'string') error(`${d}: «${k}» tiene que ser texto.`);
      largo(l.titulo, 70, `${d}, título`);
      largo(l.pregunta, 70, `${d}, pregunta`);
      largo(l.bajada, 220, `${d}, bajada`);
      switch (l.tipo) {
        case 'portada':
          exigir(l, ['titulo', 'bajada'], d);
          if (l.modelo !== undefined) await revisarModelo(l, d);
          break;
        case 'texto': {
          exigir(l, ['titulo'], d);
          if (l.cuerpo === undefined) break;
          const parrafos = Array.isArray(l.cuerpo) ? l.cuerpo : [l.cuerpo];
          if (parrafos.some((p) => typeof p !== 'string')) error(`${d}: «cuerpo» es un texto o una lista de textos.`);
          else largo(parrafos.join(' '), 220, `${d}, cuerpo`);
          break;
        }
        case 'pasos':
          exigir(l, ['titulo'], d);
          for (const p of lista(l.pasos, `${d}, pasos`, 2, 5)) {
            if (!esObjeto(p) || !lleno(p.titulo)) error(`${d}: cada paso necesita «titulo».`);
            else { largo(p.titulo, 70, `${d}, paso`); largo(p.detalle, 220, `${d}, detalle de paso`); }
          }
          break;
        case 'datos':
          exigir(l, ['titulo'], d);
          for (const f of lista(l.cifras, `${d}, cifras`, 1, 4)) {
            if (!esObjeto(f)) { error(`${d}: cada cifra tiene que ser un objeto.`); continue; }
            if (!(typeof f.valor === 'number' && Number.isFinite(f.valor)) && !lleno(f.valor)) error(`${d}: cada cifra necesita «valor».`);
            if (f.unidad !== undefined && !lleno(f.unidad)) error(`${d}: «unidad» tiene que ser texto.`);
            if (!lleno(f.etiqueta)) error(`${d}: la cifra «${f.valor}» necesita «etiqueta».`);
            if (!['dato', 'supuesto'].includes(f.origen)) error(`${d}: la cifra «${f.valor}» necesita «origen»: "dato" o "supuesto".`);
          }
          break;
        case 'imagen':
          exigir(l, ['alt'], d);
          revisarMedio(l.archivo, d);
          if (l.encaje !== undefined && !['cubrir', 'contener'].includes(l.encaje)) error(`${d}: «encaje» es "cubrir" o "contener".`);
          break;
        case 'modelo3d':
          exigir(l, ['titulo'], d);
          await revisarModelo(l, d);
          break;
        case 'encuesta':
          exigir(l, ['pregunta'], d);
          for (const o of lista(l.opciones, `${d}, opciones`, 2, 6)) {
            if (!lleno(o)) error(`${d}: cada opción tiene que ser texto.`);
            largo(o, 40, `${d}, opción`);
          }
          break;
        case 'cierre':
          exigir(l, ['titulo'], d);
          if (l.enlace !== undefined && !/^https?:\/\/\S+$/i.test(String(l.enlace))) error(`${d}: «enlace» tiene que ser una URL http o https.`);
          break;
        default:
          error(`${d}: tipo «${l.tipo}» desconocido.`);
      }
    }
  }

  // Los comentarios del usuario están atados a los id: si cambian, se pierden.
  if (idsBoceto && contenido) {
    const ids = new Set((Array.isArray(contenido.laminas) ? contenido.laminas : []).map((l) => l?.id));
    const faltan = [...idsBoceto].filter((i) => !ids.has(i));
    const sobran = [...ids].filter((i) => typeof i === 'string' && !idsBoceto.has(i));
    if (faltan.length) aviso(`contenido.json: faltan láminas del boceto (${faltan.join(', ')}).`);
    if (sobran.length) aviso(`contenido.json: hay láminas que no están en el boceto (${sobran.join(', ')}).`);
  }

  const estilo = path.join(carpeta, 'estilo.css');
  if (fs.existsSync(estilo)) revisarEstilo(fs.readFileSync(estilo, 'utf8'), error, aviso);
  if (!fs.existsSync(path.join(carpeta, 'boceto.json')) && !fs.existsSync(path.join(carpeta, 'contenido.json'))) {
    error('No hay ni boceto.json ni contenido.json.');
  }
  return fin();
}

const directo = process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href;
if (directo) {
  const slug = process.argv[2];
  if (!slug) { console.error('Uso: node herramientas/validar.mjs <slug>'); process.exit(1); }
  const { errores, avisos } = await validar(slug);
  for (const e of errores) console.log(`Error: ${e}`);
  for (const a of avisos) console.log(`Aviso: ${a}`);
  console.log(`${slug}: ${errores.length} errores, ${avisos.length} avisos.`);
  process.exitCode = errores.length ? 1 : 0;
}
