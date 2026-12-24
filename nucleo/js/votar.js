const pregunta = document.getElementById('pregunta');
const opciones = document.getElementById('opciones');
const pie = document.getElementById('pie');
const conexion = document.getElementById('conexion');

const memoria = new Map(); // respaldo si localStorage está bloqueado
const leer = (k) => { try { return localStorage.getItem(k) ?? memoria.get(k); } catch { return memoria.get(k); } };
const guardar = (k, v) => { memoria.set(k, v); try { localStorage.setItem(k, v); } catch { /* queda en memoria */ } };

// En http://IP no hay contexto seguro: randomUUID no existe, getRandomValues sí.
function identificador() {
  let id = leer('votante');
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(id ?? '')) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    guardar('votante', id);
  }
  return id;
}
const votante = identificador();

let activa = null;
let dibujada = ''; // pregunta y modo ya pintados, para no recrear botones (ni perder el foco)
let enviando = false;
// La «ronda» cambia al reiniciar la encuesta: un voto anterior deja de contar.
const claveVoto = () => `voto:${activa.clave}:${activa.ronda}`;

function crear(etiqueta, clase, texto) {
  const e = document.createElement(etiqueta);
  if (clase) e.className = clase;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function pintar() {
  if (!activa) {
    pregunta.textContent = 'Espera la siguiente pregunta.';
    opciones.replaceChildren();
    pie.textContent = '';
    dibujada = '';
    return;
  }
  const guardado = leer(claveVoto());
  const mio = guardado === undefined || guardado === null ? null : Number(guardado);
  const marca = `${claveVoto()}:${mio ?? '-'}:${activa.opciones.join('|')}`;
  pregunta.textContent = activa.pregunta;

  if (marca !== dibujada) {
    dibujada = marca;
    pie.textContent = '';
    opciones.replaceChildren(...activa.opciones.map((texto, i) => {
      if (mio === null) {
        const b = crear('button', 'opcion', texto);
        b.type = 'button';
        b.addEventListener('click', () => votar(i));
        return b;
      }
      const fila = crear('div', `resultado${i === mio ? ' mia' : ''}`);
      const linea = crear('div', 'resultado-texto');
      const nombre = crear('span', '', texto);
      if (i === mio) nombre.append(crear('span', 'tu-voto', 'Tu voto'));
      linea.append(nombre, crear('b'));
      const pista = crear('div', 'pista');
      const relleno = crear('div', 'relleno');
      relleno.style.transform = 'scaleX(0)';
      pista.append(relleno);
      fila.append(linea, pista);
      return fila;
    }));
  }
  if (mio === null) return;
  const { conteos, total } = activa;
  [...opciones.children].forEach((fila, i) => {
    const parte = total ? conteos[i] / total : 0;
    fila.querySelector('b').textContent = `${Math.round(parte * 100)} %`;
    // Tras un cuadro, para que la primera vez la barra crezca desde cero.
    requestAnimationFrame(() => { fila.querySelector('.relleno').style.transform = `scaleX(${parte})`; });
  });
  pie.textContent = `${total} ${total === 1 ? 'voto' : 'votos'} hasta ahora.`;
}

async function votar(opcion) {
  if (enviando || !activa) return;
  enviando = true;
  const { clave } = activa;
  const llave = claveVoto();
  opciones.querySelectorAll('button').forEach((b) => { b.disabled = true; });
  pie.textContent = 'Enviando tu voto…';
  let error = '';
  try {
    const r = await fetch('../api/voto', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ clave, opcion, votante }),
    });
    const cuerpo = await r.json();
    if (r.ok || r.status === 409) guardar(llave, String(cuerpo.opcion));
    else error = r.status === 410 ? 'Esa pregunta ya se cerró.' : cuerpo.error;
    if (r.ok) {
      const sala = await fetch('../api/sala').then((x) => x.json()).catch(() => null);
      if (sala) activa = sala.activa;
    }
  } catch {
    error = 'No se pudo enviar. Revisa tu wifi y vuelve a tocar.';
  }
  enviando = false;
  pintar();
  if (error) {
    opciones.querySelectorAll('button').forEach((b) => { b.disabled = false; });
    pie.textContent = error;
  }
}

let fuente;
function conectar() {
  fuente?.close();
  fuente = new EventSource('../api/eventos');
  fuente.addEventListener('open', () => { conexion.hidden = true; });
  fuente.addEventListener('sala', (e) => {
    conexion.hidden = true;
    activa = JSON.parse(e.data).activa;
    pintar();
  });
  fuente.addEventListener('error', () => {
    conexion.hidden = false;
    // Si el navegador se rinde (respuesta que no es 200), se vuelve a abrir a mano.
    if (fuente.readyState === EventSource.CLOSED) setTimeout(conectar, 3000);
  });
}
// Los celulares cortan la conexión al bloquear la pantalla.
document.addEventListener('visibilitychange', () => { if (!document.hidden) conectar(); });
conectar();
