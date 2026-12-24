const estado = document.getElementById('estado');
const lista = document.getElementById('lista');

function crear(etiqueta, texto, atributos = {}) {
  const e = document.createElement(etiqueta);
  if (texto) e.textContent = texto;
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

function fila({ slug, titulo, tieneBoceto, tieneContenido }) {
  const li = crear('li');
  const datos = crear('div');
  datos.append(crear('h2', titulo), crear('p', tieneContenido ? slug : `${slug}: falta construir la presentación`));
  const enlaces = crear('div', '', { class: 'enlaces' });
  if (tieneBoceto) enlaces.append(crear('a', 'Revisar boceto', { href: `boceto.html?p=${slug}` }));
  if (tieneContenido) enlaces.append(crear('a', 'Presentar', { href: `presentacion.html?p=${slug}`, class: 'principal' }));
  li.append(datos, enlaces);
  return li;
}

async function iniciar() {
  try {
    const r = await fetch('../api/presentaciones');
    if (!r.ok) throw new Error((await r.json()).error);
    const todas = await r.json();
    lista.replaceChildren(...todas.map(fila));
    estado.textContent = todas.length ? '' : 'Todavía no hay ninguna. Pídele una a tu agente, o créala con: node herramientas/nueva.mjs mi-charla "Título"';
  } catch {
    estado.textContent = 'No se pudo leer la lista. Abre esta página con «node servidor.mjs», en http://localhost, desde la laptop.';
  }
}
iniciar();
