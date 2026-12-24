const pagina = document.getElementById('pagina');
const slug = new URLSearchParams(location.search).get('p') ?? '';
const ESTILOS = [
  { id: 'noche', nombre: 'Noche', uso: 'Sala a oscuras o pantalla grande' },
  { id: 'papel', nombre: 'Papel', uso: 'Sala iluminada, clase o sustentación' },
  { id: 'pizarra', nombre: 'Pizarra', uso: 'Aula y taller, tono cercano' },
];
const DECISIONES = [['va', 'Va así'], ['cambiar', 'Cambiar'], ['quitar', 'Quitar']];

/** Crea un elemento; los textos entran siempre como texto, nunca como HTML. */
function el(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.filter((h) => h !== null && h !== undefined && h !== false));
  return e;
}

function mostrarError(titulo, ...parrafos) {
  pagina.replaceChildren(el('div', { class: 'estado-pagina', role: 'alert' },
    el('h1', {}, titulo), ...parrafos.map((p) => el('p', {}, p)),
    el('p', {}, el('a', { href: 'inicio.html' }, 'Ver la lista de presentaciones'))));
}

/* ---------- Croquis ---------- */

const rect = (x, y, w, h, clase, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${clase}" ${extra}/>`;

// Dibujos fijos (sin datos del usuario), en un lienzo de 160×90.
const DIBUJOS = {
  portada: () => rect(11, 68, 26, 2.5, 's-acento') + rect(11, 75, 62, 2.5, 's-suave')
    + '<circle cx="128" cy="34" r="22" class="s-linea"/><ellipse cx="128" cy="34" rx="22" ry="8" class="s-guia"/>',
  texto: () => [0, 1, 2].map((i) => rect(11, 44 + i * 9, [104, 96, 70][i], 3, 's-suave')).join('') + rect(11, 75, 18, 2, 's-acento'),
  pasos: (n) => {
    const total = Math.min(5, Math.max(2, n || 3));
    const ancho = 138 / total;
    return '<path d="M16 52H144" class="s-linea"/>' + Array.from({ length: total }, (_, i) =>
      `<circle cx="${16 + i * ancho}" cy="52" r="4.5" class="${i === 0 ? 's-acento' : 's-fondo2'}"/>`
      + rect(12 + i * ancho, 62, ancho - 9, 2.5, 's-suave') + rect(12 + i * ancho, 68, ancho - 15, 2.5, 's-suave')).join('');
  },
  datos: (n) => {
    const total = Math.min(4, Math.max(1, n || 2));
    const ancho = 138 / total;
    return Array.from({ length: total }, (_, i) => rect(11 + i * ancho, 44, ancho * 0.6, 17, i === 0 ? 's-acento' : 's-texto')
      + rect(11 + i * ancho, 67, ancho * 0.7, 3, 's-suave')).join('');
  },
  imagen: () => rect(8, 8, 144, 60, 's-fondo2') + '<circle cx="122" cy="24" r="7" class="s-acento"/><path d="M8 68L52 34L78 54L98 42L134 68Z" class="s-suave"/>',
  // Un objeto que se desarma: tres piezas separadas sobre un mismo eje.
  modelo3d: () => '<path d="M112 6V82" class="s-guia"/>'
    + '<path d="M112 8l22 9-22 9-22-9z" class="s-acento"/>'
    + '<path d="M90 36l22 9 22-9v11l-22 9-22-9z" class="s-fondo2"/><path d="M112 27l22 9-22 9-22-9z" class="s-fondo2"/>'
    + '<path d="M90 64l22 9 22-9v8l-22 9-22-9z" class="s-fondo2"/><path d="M112 55l22 9-22 9-22-9z" class="s-fondo2"/>'
    + '<ellipse cx="80" cy="66" rx="6" ry="9" class="s-acento2"/><path d="M87 65L96 62" class="s-guia"/>'
    + rect(11, 66, 40, 2.5, 's-suave') + rect(11, 72, 30, 2.5, 's-suave'),
  encuesta: () => [70, 44, 56].map((w, i) => rect(11, 46 + i * 12, 90, 7, 's-fondo2') + rect(11, 46 + i * 12, w, 7, i === 0 ? 's-acento' : 's-acento2')).join('')
    + rect(118, 46, 31, 31, 's-texto') + qr(121, 49),
  cierre: () => rect(11, 70, 46, 2.5, 's-suave') + rect(116, 38, 33, 33, 's-texto') + qr(120, 42),
};

function qr(x, y) {
  let s = '';
  for (let f = 0; f < 5; f++) for (let c = 0; c < 5; c++) {
    if ((f * 3 + c * 5 + f * c) % 4 !== 1) s += `<rect x="${x + c * 5}" y="${y + f * 5}" width="4.6" height="4.6" style="fill:var(--fondo)"/>`;
  }
  return s;
}

function croquis(lamina) {
  const tipo = Object.hasOwn(DIBUJOS, lamina.tipo) ? lamina.tipo : 'texto';
  const caja = el('div', { class: `croquis croquis-${tipo}`, role: 'img', 'aria-label': `Croquis de la lámina: ${lamina.titulo ?? ''}` });
  caja.innerHTML = `<svg viewBox="0 0 160 90" aria-hidden="true">${DIBUJOS[tipo](lamina.contenido?.length)}</svg>`;
  caja.append(el('p', { class: 'croquis-titulo' }, lamina.titulo ?? ''));
  return caja;
}

/* ---------- Estilos ---------- */

const variables = {};
const hojaCroquis = document.head.appendChild(document.createElement('style'));

async function cargarEstilos() {
  await Promise.all(ESTILOS.map(async ({ id }) => {
    const css = await fetch(`estilos/${id}.css`).then((r) => (r.ok ? r.text() : ''));
    variables[id] = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+);/g)].map((m) => [m[1], m[2].trim()]);
  }));
}

// «propio» aún no tiene colores: se dibuja con los recomendados.
function pintarCroquis(estilo, recomendado) {
  const v = variables[estilo] ?? variables[recomendado] ?? variables.noche ?? [];
  hojaCroquis.textContent = `.croquis{${v.map(([k, val]) => `${k}:${val}`).join(';')}}`;
}

/* ---------- Guardado ---------- */

const CLAVE_LOCAL = `boceto-pendiente:${slug}`;
let pendiente = {};
let reloj = null;
let enVuelo = false;
let fallos = 0;

const hayCambios = () => Object.keys(pendiente).length > 0;
const unir = (viejo, nuevo) => {
  const r = { ...viejo, ...nuevo };
  if (viejo.etapas || nuevo.etapas) r.etapas = { ...viejo.etapas, ...nuevo.etapas };
  if (viejo.laminas || nuevo.laminas) {
    r.laminas = { ...viejo.laminas };
    for (const [id, v] of Object.entries(nuevo.laminas ?? {})) r.laminas[id] = { ...r.laminas[id], ...v };
  }
  return r;
};
// Copia local por si se cierra la pestaña con el servidor caído.
function respaldar() {
  try {
    if (hayCambios()) localStorage.setItem(CLAVE_LOCAL, JSON.stringify(pendiente));
    else localStorage.removeItem(CLAVE_LOCAL);
  } catch { /* almacenamiento bloqueado */ }
}

function indicar(texto, mal = false) {
  const g = document.getElementById('guardado');
  g.textContent = texto;
  g.classList.toggle('mal', mal);
}

function programar(ms) {
  clearTimeout(reloj);
  reloj = setTimeout(guardar, ms);
}

async function guardar() {
  clearTimeout(reloj);
  if (enVuelo || !hayCambios()) return;
  const lote = pendiente;
  pendiente = {};
  enVuelo = true;
  indicar('Guardando…');
  try {
    const r = await fetch(`../api/notas?p=${encodeURIComponent(slug)}`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ seccion: 'boceto', datos: lote }),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? `Error ${r.status}`);
    fallos = 0;
    indicar('Guardado');
    if (lote.estado === 'enviado' && pendiente.estado === undefined && !hayCambios()) marcarEnviado(true);
    enVuelo = false;
    respaldar();
    if (hayCambios()) programar(600);
  } catch (e) {
    pendiente = unir(lote, pendiente);
    enVuelo = false;
    fallos += 1;
    respaldar();
    const motivo = e instanceof TypeError ? 'el servidor no responde' : e.message;
    indicar(`No se pudo guardar (${motivo}). Se reintenta solo; no cierres la página.`, true);
    programar(Math.min(15000, 2000 * fallos));
  }
}

function marcarEnviado(si) {
  const boton = document.getElementById('enviar');
  boton.disabled = si;
  boton.textContent = si ? 'Comentarios enviados' : 'Enviar comentarios';
  document.getElementById('listo').hidden = !si;
  medirBarra();
}

function cambiar(delta) {
  pendiente = unir(pendiente, { ...delta, estado: 'borrador' });
  marcarEnviado(false);
  respaldar();
  indicar('Sin guardar todavía…');
  programar(600);
}

addEventListener('pagehide', () => {
  if (!hayCambios()) return;
  fetch(`../api/notas?p=${encodeURIComponent(slug)}`, {
    method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ seccion: 'boceto', datos: pendiente }),
  }).catch(() => {});
});

const medirBarra = () => document.body.style.setProperty('--alto-barra', `${document.getElementById('barra').offsetHeight + 24}px`);

/* ---------- Página ---------- */

function selectorEstilo(boceto, notas) {
  const recomendado = boceto.estilo?.recomendado;
  const elegido = notas.estilo || recomendado || 'noche';
  const elegir = (id) => {
    pintarCroquis(id, recomendado);
    ayuda.hidden = id !== 'propio';
    cambiar({ estilo: id });
  };
  const radio = (id) => el('input', { type: 'radio', name: 'estilo', value: id, checked: elegido === id, onchange: () => elegir(id) });
  const ayuda = el('p', { class: 'propio-ayuda', hidden: elegido !== 'propio' },
    'Descríbelo en la nota general: colores, tipografía, logo o un ejemplo que te guste.',
    el('button', { type: 'button', onclick: () => document.getElementById('general').focus() }, 'Escribirlo ahora'));

  const opciones = ESTILOS.map(({ id, nombre, uso }) => {
    const muestra = el('span', { class: 'muestra', 'aria-hidden': 'true' },
      el('strong', {}, boceto.titulo ?? 'Tu charla'), el('em', {}, 'Así se ve el texto de apoyo'), el('i'));
    for (const [k, v] of variables[id] ?? []) muestra.style.setProperty(k, v);
    return el('label', { class: 'estilo' }, radio(id), muestra,
      el('span', { class: 'estilo-nombre' }, nombre, recomendado === id && el('span', { class: 'marca-recomendado' }, 'Recomendado'), el('small', {}, uso)),
      recomendado === id && el('span', { class: 'motivo', style: 'display:block' }, boceto.estilo?.motivo ?? ''));
  });

  return el('section', { class: 'seccion' },
    el('h2', {}, 'Elige el estilo'),
    el('fieldset', {}, el('legend', { class: 'rotulo' }, 'Los croquis de abajo cambian con tu elección.'),
      el('div', { class: 'estilos' }, ...opciones),
      el('label', { class: 'propio' }, radio('propio'),
        recomendado === 'propio' ? `Tengo mi propio estilo (recomendado: ${boceto.estilo?.motivo ?? ''})` : 'Tengo mi propio estilo'),
      ayuda));
}

function detalle(l, fuentes) {
  const citas = (l.fuentes ?? []).map((id) => {
    const f = fuentes.get(id);
    if (!f) return el('li', {}, String(id));
    const web = /^https?:\/\//i.test(f.donde ?? '');
    return el('li', {}, web ? el('a', { href: f.donde, rel: 'noopener noreferrer', target: '_blank' }, f.titulo ?? f.donde) : f.titulo ?? id,
      f.fecha ? ` (${f.fecha})` : '');
  });
  const fila = (nombre, valor) => valor && el('div', {}, el('dt', {}, nombre), el('dd', {}, valor));
  return el('div', { class: 'detalle' },
    el('h3', {}, l.titulo ?? l.id),
    el('p', { class: 'meta' }, [l.tipo === 'modelo3d' ? 'modelo 3D' : l.tipo, l.segundos ? `${l.segundos} s` : ''].filter(Boolean).join(', ')),
    el('dl', {},
      fila('La sala se lleva', l.mensaje),
      fila('Contenido', l.contenido?.length ? el('ul', {}, ...l.contenido.map((c) => el('li', {}, String(c)))) : null),
      fila('Propuesta', l.propuesta),
      fila('Fuentes', citas.length ? el('ul', {}, ...citas) : null)),
    l.falta ? el('p', { class: 'falta' }, `Falta: ${l.falta}`) : null);
}

function lamina(l, fuentes, notas, decisiones) {
  const guardada = Object.hasOwn(notas.laminas ?? {}, l.id) ? notas.laminas[l.id] : {};
  decisiones.set(l.id, guardada.decision ?? '');
  let fila;
  const radios = DECISIONES.map(([valor, texto]) => el('label', {},
    el('input', {
      type: 'radio', name: `decision-${l.id}`, value: valor, checked: guardada.decision === valor,
      onchange: () => {
        decisiones.set(l.id, valor);
        fila.classList.toggle('fuera', valor === 'quitar');
        resumir(decisiones);
        cambiar({ laminas: { [l.id]: { decision: valor } } });
      },
    }),
    el('span', {}, texto)));
  const nota = el('textarea', { rows: 4, maxlength: 4000, placeholder: '¿Qué cambiarías o agregarías?', oninput: () => cambiar({ laminas: { [l.id]: { nota: nota.value } } }) });
  nota.value = guardada.nota ?? '';
  fila = el('article', { class: `lamina${guardada.decision === 'quitar' ? ' fuera' : ''}` },
    croquis(l), detalle(l, fuentes),
    el('div', { class: 'revision' },
      el('fieldset', { class: 'decisiones', 'aria-label': `Decisión sobre «${l.titulo ?? l.id}»` }, ...radios),
      el('label', {}, el('span', {}, 'Tu comentario'), nota)));
  return fila;
}

function etapa(e, fuentes, notas, decisiones) {
  const texto = el('textarea', { rows: 2, maxlength: 4000, placeholder: 'Orden, ritmo, algo que falte en esta parte', oninput: () => cambiar({ etapas: { [e.id]: texto.value } }) });
  texto.value = (Object.hasOwn(notas.etapas ?? {}, e.id) && notas.etapas[e.id]) || '';
  return el('section', { class: 'seccion' },
    el('div', { class: 'etapa-cabecera' },
      el('div', {}, el('h2', {}, e.nombre ?? e.id), el('p', {}, e.proposito ?? '')),
      el('label', {}, el('span', {}, `Comentario sobre «${e.nombre ?? e.id}»`), texto)),
    ...(e.laminas ?? []).map((l) => lamina(l, fuentes, notas, decisiones)));
}

function resumir(decisiones) {
  const n = { va: 0, cambiar: 0, quitar: 0, '': 0 };
  for (const d of decisiones.values()) n[d] += 1;
  document.getElementById('resumen').textContent = `${n.va} ${n.va === 1 ? 'va' : 'van'}, ${n.cambiar} por cambiar, ${n.quitar} fuera, ${n['']} sin revisar`;
}

function cabecera(boceto, laminas) {
  const suma = laminas.reduce((s, l) => s + (Number(l.segundos) || 0), 0);
  const tiempo = `${Math.floor(suma / 60)} min ${String(Math.round(suma % 60)).padStart(2, '0')} s`;
  const dato = (nombre, valor) => el('p', {}, `${nombre}: `, el('b', {}, valor));
  return el('header', {},
    el('h1', {}, boceto.titulo ?? slug),
    el('div', { class: 'datos' },
      dato('Público', boceto.publico ?? 'sin definir'),
      dato('Tiempo pedido', `${boceto.minutos ?? '?'} min`),
      dato('Suman las láminas', tiempo)),
    el('p', { class: 'idea' }, boceto.idea ?? ''),
    boceto.preguntas?.length ? el('div', { class: 'preguntas' },
      el('h2', {}, 'Tu agente necesita que le respondas'),
      el('ol', {}, ...boceto.preguntas.map((p) => el('li', {}, String(p)))),
      el('p', {}, 'Contéstalas en la nota general, abajo.')) : null);
}

async function iniciar() {
  if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(slug)) {
    return mostrarError('No sé qué boceto abrir', 'La dirección tiene que terminar en ?p=nombre-de-tu-charla.');
  }
  let respuesta;
  try { respuesta = await fetch(`../presentaciones/${slug}/boceto.json`, { cache: 'no-store' }); } catch {
    return mostrarError('No se pudo conectar', 'Revisa que el servidor siga abierto (node servidor.mjs) y recarga la página.');
  }
  if (!respuesta.ok) {
    return mostrarError('Todavía no hay boceto', `No encontré presentaciones/${slug}/boceto.json. Pídele a tu agente que lo escriba y recarga.`);
  }
  let boceto;
  try {
    boceto = await respuesta.json();
    if (!Array.isArray(boceto?.etapas)) throw new Error('falta la lista «etapas»');
  } catch (e) {
    return mostrarError('El boceto tiene un error', `boceto.json no se puede leer: ${e.message}`, `Pídele a tu agente que ejecute: node herramientas/validar.mjs ${slug}`);
  }

  let notas = {};
  let problema = '';
  try {
    const r = await fetch(`../api/notas?p=${slug}`);
    const cuerpo = await r.json();
    if (!r.ok) throw new Error(cuerpo.error);
    notas = cuerpo.boceto ?? {};
  } catch (e) {
    problema = `No se pueden leer ni guardar comentarios${e.message && !(e instanceof SyntaxError) ? `: ${e.message}` : ': abre la página con node servidor.mjs'}`;
  }
  await cargarEstilos().catch(() => {});

  // Lo que quedó sin guardar la vez anterior manda sobre lo del servidor.
  let resto = null;
  try { resto = JSON.parse(localStorage.getItem(CLAVE_LOCAL)); } catch { /* sin copia */ }
  if (resto) notas = unir(notas, resto);

  const etapas = boceto.etapas.filter(Boolean);
  const laminas = etapas.flatMap((e) => e.laminas ?? []);
  const fuentes = new Map((boceto.fuentes ?? []).map((f) => [f.id, f]));
  const decisiones = new Map();
  document.title = `Boceto: ${boceto.titulo ?? slug}`;
  pintarCroquis(notas.estilo, boceto.estilo?.recomendado);
  pagina.replaceChildren(
    ...(problema ? [el('p', { class: 'sin-servidor', role: 'alert' }, problema)] : []),
    cabecera(boceto, laminas),
    selectorEstilo(boceto, notas),
    ...etapas.map((e) => etapa(e, fuentes, notas, decisiones)),
    ...(laminas.length ? [] : [el('p', { class: 'estado-pagina' }, 'Este boceto todavía no tiene láminas.')]));

  const general = document.getElementById('general');
  general.value = notas.general ?? '';
  general.addEventListener('input', () => cambiar({ general: general.value }));
  document.getElementById('enviar').addEventListener('click', () => {
    // El estilo mostrado cuenta como elegido aunque no se haya tocado.
    const estilo = document.querySelector('input[name="estilo"]:checked')?.value;
    pendiente = unir(pendiente, { estado: 'enviado', ...(estilo ? { estilo } : {}) });
    respaldar();
    guardar();
  });
  document.getElementById('barra').hidden = false;
  resumir(decisiones);
  marcarEnviado(notas.estado === 'enviado');
  new ResizeObserver(medirBarra).observe(document.getElementById('barra'));
  if (resto) { pendiente = resto; guardar(); }
}

iniciar();
