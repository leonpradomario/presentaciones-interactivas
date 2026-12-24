// Visor 3D de las láminas: un solo renderer compartido, despiece interrumpible y etiquetas HTML.
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { el, svg, variable } from "./util.js";

const ANCHO = 1920, ALTO = 1080, FOV = 28;
const FOCAL = ALTO / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
const DURACION = 0.9, ESCALON = 0.045;
const ARRIBA = new THREE.Vector3(0, 1, 0);

// Zonas del escenario (px) donde debe caber el modelo en cada situación.
const ZONAS = {
  fondo: { x0: 1060, y0: 200, x1: 1850, y1: 940 },
  armado: { x0: 560, y0: 230, x1: 1800, y1: 1010 },
  abierto: { x0: 570, y0: 60, x1: 1430, y1: 1015 },
};

let renderer = null, entorno = null;

function obtenerRenderer() {
  if (renderer) return renderer;
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "visor-canvas";
  const pmrem = new THREE.PMREMGenerator(renderer);
  const sala = new RoomEnvironment();
  entorno = pmrem.fromScene(sala, 0.03).texture;
  sala.dispose();
  pmrem.dispose();
  return renderer;
}

const suave = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const acotar = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// Distancia y punto de mira para que los puntos llenen la zona, vistos desde `dir`.
function encuadrar(puntos, centro, dir, zona, ejeFijo) {
  const f = dir.clone().negate();
  const r = new THREE.Vector3().crossVectors(f, ARRIBA).normalize();
  const u = new THREE.Vector3().crossVectors(r, f);
  const mira = centro.clone(), d = new THREE.Vector3();
  let dist = 12;
  for (let i = 0; i < 16; i++) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of puntos) {
      d.subVectors(p, mira);
      const fondo = Math.max(0.5, dist + d.dot(f));
      const sx = (d.dot(r) * FOCAL) / fondo, sy = (d.dot(u) * FOCAL) / fondo;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    if (!ejeFijo) mira.addScaledVector(r, (((x0 + x1) / 2) * dist) / FOCAL);
    mira.addScaledVector(u, (((y0 + y1) / 2) * dist) / FOCAL);
    const ancho = ejeFijo ? 2 * Math.max(-x0, x1) : x1 - x0;
    dist *= Math.max(ancho / (zona.x1 - zona.x0), (y1 - y0) / (zona.y1 - zona.y0));
  }
  return { mira, dist, ox: ANCHO / 2 - (zona.x0 + zona.x1) / 2, oy: ALTO / 2 - (zona.y0 + zona.y1) / 2 };
}

function esquinas(caja) {
  const { min: a, max: b } = caja, lista = [];
  for (const x of [a.x, b.x]) for (const y of [a.y, b.y]) for (const z of [a.z, b.z]) lista.push(new THREE.Vector3(x, y, z));
  return lista;
}

/**
 * modo "fondo": decorativo. modo "interactivo": rotar, desarmar y resaltar.
 * alCambiar({ abierto, pieza }) avisa a la lámina.
 */
export function crearVisor({ nombre, modo, movimiento, escala, alCambiar = () => {} }) {
  const interactivo = modo === "interactivo";
  const elemento = el("div", "visor visor-" + modo);
  const lienzo = el("div", "visor-lienzo");
  elemento.append(lienzo);
  let lineas, capa;
  if (interactivo) {
    lienzo.dataset.interactivo = "";
    lineas = svg("svg", { class: "visor-lineas", viewBox: `0 0 ${ANCHO} ${ALTO}` });
    capa = el("div", "visor-etiquetas");
    elemento.append(lineas, capa);
  }

  let destruido = false, activo = false, listo = false, cuadro = 0;
  let escena, camara, controles, modelo, piezas = [], luces, vistas, colorAcento;
  let abierto = false, seleccion = null, tiempo = 0, total = DURACION;
  let tocado = false, orden = 0, anterior = 0, reloj = 0, columnas = [480, 1500];
  const rayo = new THREE.Raycaster(), v = new THREE.Vector3(), esf = new THREE.Spherical();

  async function cargar() {
    if (!/^[a-z0-9][a-z0-9-]{0,60}$/.test(nombre)) throw new Error(`Nombre de modelo no válido: ${nombre}`);
    const modulo = await import(`../../modelos/${nombre}.js`);
    if (destruido) return;
    obtenerRenderer();
    const colores = {};
    for (const [k, css] of [["fondo", "--fondo"], ["texto", "--texto"], ["acento", "--acento"], ["acento2", "--acento-2"], ["linea", "--linea"]])
      colores[k] = new THREE.Color(variable(css));
    colorAcento = colores.acento;
    modelo = modulo.crear({ THREE, RoundedBoxGeometry, colores });
    const oscuro = getComputedStyle(document.documentElement).colorScheme !== "light";

    escena = new THREE.Scene();
    escena.environment = entorno;
    escena.environmentIntensity = oscuro ? 0.55 : 0.75;
    escena.add(modelo.grupo);

    const principal = new THREE.DirectionalLight(0xfff3e4, oscuro ? 2.3 : 2.0);
    principal.castShadow = true;
    principal.shadow.mapSize.set(2048, 2048);
    Object.assign(principal.shadow.camera, { left: -4, right: 4, top: 6, bottom: -4, near: 1, far: 22 });
    principal.shadow.radius = 7;
    principal.shadow.bias = -0.0004;
    principal.shadow.normalBias = 0.02;
    const contra = new THREE.DirectionalLight(colores.acento, oscuro ? 3.2 : 1.4);
    const relleno = new THREE.DirectionalLight(colores.acento2, oscuro ? 1.1 : 0.5);
    escena.add(principal, contra, relleno);
    // [luz, ángulo respecto a la cámara, altura, radio]: la iluminación acompaña al giro.
    luces = [[principal, 0.75, 7, 4], [contra, Math.PI + 0.7, 3, 6], [relleno, -1.7, 2, 6]];

    // El degradado se calcula por píxel y lleva ruido en el alfa: sobre un fondo oscuro, una
    // textura de 8 bits deja anillos visibles, y se notan más al filmar la pantalla.
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), new THREE.ShaderMaterial({
      uniforms: { color: { value: new THREE.Color(variable("--fondo-2")) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `
        uniform vec3 color; varying vec2 vUv;
        float ruido(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
        void main() {
          float r = clamp(length(vUv - 0.5) * 2.0, 0.0, 1.0);
          float a = pow(1.0 - smoothstep(0.0, 1.0, r), 1.3);
          a += (ruido(gl_FragCoord.xy) - 0.5) * 0.12 * smoothstep(0.0, 0.08, a);
          gl_FragColor = vec4(color, clamp(a, 0.0, 1.0));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, toneMapped: false,
    }));
    piso.rotation.x = -Math.PI / 2;
    piso.position.y = -0.006;
    piso.renderOrder = -2;
    const sombra = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: oscuro ? 0.45 : 0.18, depthWrite: false }));
    sombra.rotation.x = -Math.PI / 2;
    sombra.position.y = -0.003;
    sombra.receiveShadow = true;
    sombra.renderOrder = -1;
    escena.add(piso, sombra);

    camara = new THREE.PerspectiveCamera(FOV, ANCHO / ALTO, 0.1, 100);
    prepararPiezas();
    prepararVistas();
    // Si ya se pidió verlo desarmado mientras cargaba, empieza así, sin animar.
    tiempo = abierto ? total : 0;

    camara.position.copy(vistas.armado.mira).addScaledVector(vistas.dir, vistas.armado.dist);
    controles = new OrbitControls(camara, lienzo);
    controles.enableZoom = false;
    controles.enablePan = false;
    controles.enableDamping = true;
    controles.dampingFactor = 0.08;
    controles.minPolarAngle = 0.55;
    controles.maxPolarAngle = 1.5;
    controles.autoRotateSpeed = 0.7;
    controles.target.copy(vistas.armado.mira);
    controles.enabled = interactivo;
    controles.addEventListener("start", () => { lienzo.classList.add("arrastrando"); });
    controles.addEventListener("end", () => { lienzo.classList.remove("arrastrando"); });
    if (interactivo) escuchar();
    listo = true;
    if (activo) arrancar();
  }

  function prepararPiezas() {
    modelo.grupo.updateMatrixWorld(true);
    total = DURACION + ESCALON * Math.max(0, modelo.piezas.length - 1);
    piezas = modelo.piezas.map((p, i) => {
      const caja = new THREE.Box3().setFromObject(p.objeto);
      const materiales = [], copias = new Map(), mallas = [];
      // Cada pieza con sus propios materiales para atenuar o resaltar sin afectar a las demás.
      const copiar = (m) => {
        if (!copias.has(m)) {
          const c = m.clone();
          copias.set(m, c);
          materiales.push({ m: c, opacidad: c.opacity, transparente: c.transparent, profundidad: c.depthWrite, emisivo: c.emissive?.clone().multiplyScalar(c.emissiveIntensity) });
        }
        return copias.get(m);
      };
      p.objeto.traverse((o) => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map(copiar) : copiar(o.material);
        o.userData.pieza = i;
        mallas.push({ o, sombra: o.castShadow });
      });
      const datos = {
        ...p, i, caja, materiales, mallas, nivel: 1, brillo: 0,
        base: p.objeto.position.clone(), giroBase: p.objeto.rotation.clone(),
        fuera: new THREE.Vector3(...p.desarmada),
        // «ancla» (opcional) fija dónde termina la línea de la etiqueta; si no, el centro de la pieza.
        centro: p.ancla ? p.objeto.localToWorld(new THREE.Vector3(...p.ancla)) : caja.getCenter(new THREE.Vector3()),
      };
      if (interactivo) {
        datos.boton = el("button", "etiqueta", p.nombre);
        datos.boton.type = "button";
        datos.boton.setAttribute("aria-pressed", "false");
        datos.boton.addEventListener("click", () => { fijar(true, seleccion === i ? null : i); });
        datos.linea = svg("polyline", {});
        datos.punto = svg("circle", { r: 6 });
        capa.append(datos.boton);
        lineas.append(datos.linea, datos.punto);
      }
      return datos;
    });
  }

  function prepararVistas() {
    const cam = modelo.camara;
    const mira = new THREE.Vector3(...cam.mira);
    const dir = new THREE.Vector3(...cam.posicion).sub(mira).normalize();
    const todo = new THREE.Box3();
    for (const p of piezas) todo.union(p.caja);
    const centro = todo.getCenter(new THREE.Vector3());
    centro.x = mira.x; centro.z = mira.z;

    // El modelo armado gira: se encuadra contemplando cualquier ángulo alrededor del eje vertical.
    const girados = [];
    for (const p of piezas) for (const e of esquinas(p.caja))
      for (let k = 0; k < 24; k++) girados.push(e.clone().sub(centro).applyAxisAngle(ARRIBA, (k / 24) * Math.PI * 2).add(centro));
    const lejos = [];
    for (const p of piezas) for (const e of esquinas(p.caja)) lejos.push(e.add(p.fuera));
    const cajaAbierta = new THREE.Box3().setFromPoints(lejos);
    vistas = {
      dir,
      armado: encuadrar(girados, centro, dir, ZONAS[interactivo ? "armado" : "fondo"], true),
      abierto: encuadrar(lejos, cajaAbierta.getCenter(new THREE.Vector3()), dir, ZONAS.abierto, false),
    };
    if (interactivo) repartir();
  }

  // Dos columnas: cada pieza va al lado donde queda; las centrales equilibran el reparto.
  function repartir() {
    const vista = vistas.abierto;
    const cam = new THREE.PerspectiveCamera(FOV, ANCHO / ALTO, 0.1, 100);
    cam.position.copy(vista.mira).addScaledVector(vistas.dir, vista.dist);
    cam.lookAt(vista.mira);
    cam.setViewOffset(ANCHO, ALTO, vista.ox, vista.oy, ANCHO, ALTO);
    cam.updateMatrixWorld();
    const datos = piezas.map((p) => {
      v.copy(p.centro).add(p.fuera).project(cam);
      return { p, x: ((v.x + 1) / 2) * ANCHO, y: (1 - v.y) / 2 };
    });
    const medio = ANCHO / 2 - vista.ox, cupo = Math.ceil(datos.length / 2);
    // Primero las claramente laterales; las centrales, de arriba abajo, van a la derecha (llega más alto).
    const central = (d) => Math.abs(d.x - medio) < 90;
    datos.sort((a, b) => central(a) - central(b) || (central(a) ? a.y - b.y : Math.abs(b.x - medio) - Math.abs(a.x - medio)));
    const cuenta = [0, 0];
    for (const d of datos) {
      let lado = d.x < medio ? 0 : 1;
      if (central(d)) lado = 1;
      if (cuenta[lado] >= cupo) lado = 1 - lado;
      cuenta[lado]++;
      d.p.lado = lado;
    }
    columnas = [acotar(Math.min(...datos.map((d) => d.x)) - 90, 450, 540), acotar(Math.max(...datos.map((d) => d.x)) + 90, 1380, 1490)];
  }

  function tocar(ev) {
    const r = lienzo.getBoundingClientRect();
    rayo.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2), camara);
    const golpe = rayo.intersectObjects(piezas.map((p) => p.objeto), true)[0];
    return golpe ? golpe.object.userData.pieza : null;
  }

  function escuchar() {
    let inicio = null;
    lienzo.addEventListener("pointerdown", (ev) => {
      inicio = ev.isPrimary && ev.button === 0 ? { x: ev.clientX, y: ev.clientY, t: performance.now() } : null;
    });
    lienzo.addEventListener("pointerup", (ev) => {
      if (!inicio || !listo) return;
      const quieto = Math.hypot(ev.clientX - inicio.x, ev.clientY - inicio.y) < 6 && performance.now() - inicio.t < 400;
      inicio = null;
      if (!quieto) { tocado = true; return; }
      const i = tocar(ev);
      if (!abierto) { if (i !== null) fijar(true, null); }
      else if (i === null) fijar(false, null);
      else fijar(true, i);
    });
    lienzo.addEventListener("pointermove", (ev) => {
      if (listo && ev.pointerType === "mouse" && !ev.buttons) lienzo.classList.toggle("sobre-pieza", tocar(ev) !== null);
    });
  }

  function fijar(nuevoAbierto, nuevaSeleccion, inmediato = false) {
    // Al desarmar o armar, la cámara vuelve a su encuadre aunque antes se haya rotado a mano.
    if (nuevoAbierto !== abierto) tocado = false;
    orden++;
    abierto = nuevoAbierto;
    seleccion = abierto ? nuevaSeleccion : null;
    if (inmediato) tiempo = abierto ? total : 0;
    for (const p of piezas) {
      p.boton?.classList.toggle("activa", seleccion === p.i);
      p.boton?.setAttribute("aria-pressed", String(seleccion === p.i));
    }
    alCambiar({ abierto, pieza: seleccion === null ? null : piezas[seleccion] });
  }

  function arrancar() {
    if (!listo || destruido) return;
    lienzo.append(renderer.domElement);
    renderer.setSize(ANCHO, ALTO, false);
    anterior = 0;
    cancelAnimationFrame(cuadro);
    pintar(performance.now());
  }

  function pintar(ahora) {
    if (!activo || destruido) return;
    cuadro = requestAnimationFrame(pintar);
    const dt = anterior ? acotar((ahora - anterior) / 1000, 0, 0.05) : 0.016;
    anterior = ahora;
    if (movimiento) reloj += dt;

    const ratio = Math.min(2, Math.min(devicePixelRatio, 2) * escala());
    if (Math.abs(renderer.getPixelRatio() - ratio) > 0.001) renderer.setPixelRatio(ratio);

    const meta = abierto ? total : 0;
    if (!movimiento) tiempo = meta;
    else tiempo = meta > tiempo ? Math.min(meta, tiempo + dt) : Math.max(meta, tiempo - dt);

    const apaga = movimiento ? 1 - Math.exp(-dt * 12) : 1;
    for (const p of piezas) {
      const k = suave(acotar((tiempo - p.i * ESCALON) / DURACION));
      p.objeto.position.copy(p.base).addScaledVector(p.fuera, k);
      if (p.giro) p.objeto.rotation.set(p.giroBase.x + p.giro[0] * k, p.giroBase.y + p.giro[1] * k, p.giroBase.z + p.giro[2] * k);
      p.nivel += ((seleccion === null || seleccion === p.i ? 1 : 0.15) - p.nivel) * apaga;
      p.brillo += ((seleccion === p.i ? 1 : 0) - p.brillo) * apaga;
      aplicar(p);
    }

    const k = suave(tiempo / total);
    const a = vistas.armado, b = vistas.abierto;
    controles.target.lerpVectors(a.mira, b.mira, k);
    camara.setViewOffset(ANCHO, ALTO, a.ox + (b.ox - a.ox) * k, a.oy + (b.oy - a.oy) * k, ANCHO, ALTO);
    esf.setFromVector3(v.subVectors(camara.position, controles.target));
    esf.radius = a.dist + (b.dist - a.dist) * k;
    if (abierto && !tocado) {
      // Al desarmar, la cámara vuelve al ángulo desde el que el despiece se lee mejor.
      const obj = new THREE.Spherical().setFromVector3(vistas.dir);
      const paso = movimiento ? 1 - Math.exp(-dt * 5) : 1;
      esf.theta += Math.atan2(Math.sin(obj.theta - esf.theta), Math.cos(obj.theta - esf.theta)) * paso;
      esf.phi += (obj.phi - esf.phi) * paso;
    }
    camara.position.setFromSpherical(esf).add(controles.target);
    controles.autoRotate = movimiento && !abierto && tiempo === 0;
    controles.rotateSpeed = 1 / escala();
    controles.update(dt);

    const azimut = controles.getAzimuthalAngle();
    for (const [luz, giro, altura, radio] of luces) luz.position.set(Math.sin(azimut + giro) * radio, altura, Math.cos(azimut + giro) * radio);
    modelo.animar?.(reloj);
    renderer.render(escena, camara);
    if (interactivo) etiquetar(k);
  }

  function aplicar(p) {
    const atenuada = p.nivel < 0.985;
    for (const x of p.materiales) {
      const transparente = x.transparente || atenuada;
      if (x.m.transparent !== transparente) { x.m.transparent = transparente; x.m.needsUpdate = true; }
      x.m.opacity = x.opacidad * p.nivel;
      x.m.depthWrite = atenuada ? p.nivel > 0.6 && x.profundidad : x.profundidad;
      if (x.emisivo) {
        x.m.emissive.copy(x.emisivo).lerp(colorAcento, p.brillo * 0.04);
        x.m.emissiveIntensity = 1;
      }
    }
    for (const m of p.mallas) m.o.castShadow = m.sombra && !atenuada;
  }

  function etiquetar(k) {
    const visible = acotar((k - 0.55) / 0.4);
    capa.style.opacity = lineas.style.opacity = visible;
    capa.style.visibility = lineas.style.visibility = visible > 0.02 ? "visible" : "hidden";
    if (visible <= 0.02) return;
    camara.updateMatrixWorld();
    const anclas = piezas.map((p) => {
      v.copy(p.centro).add(p.objeto.position).sub(p.base).project(camara);
      return { p, x: ((v.x + 1) / 2) * ANCHO, y: ((1 - v.y) / 2) * ALTO };
    });
    for (const lado of [0, 1]) {
      const col = anclas.filter((a) => a.p.lado === lado).sort((a, b) => a.y - b.y);
      // La columna izquierda deja libre el título (arriba) y el detalle (abajo).
      const [arriba, abajo] = lado === 0 ? [350, 670] : [90, 940];
      const paso = Math.min(78, (abajo - arriba) / Math.max(1, col.length - 1));
      col.forEach((a, i) => { a.ly = Math.max(acotar(a.y, arriba, abajo), i ? col[i - 1].ly + paso : arriba); });
      for (let i = col.length - 1, tope = abajo; i >= 0; i--) { col[i].ly = Math.min(col[i].ly, tope); tope = col[i].ly - paso; }
      const x = columnas[lado];
      for (const a of col) {
        a.p.boton.style.transform = `translate(${x}px, ${a.ly}px) translate(${lado === 0 ? "-100%" : "0"}, -50%)`;
        const codo = x + (lado === 0 ? 30 : -30);
        a.p.linea.setAttribute("points", `${x},${a.ly} ${codo},${a.ly} ${a.x},${a.y}`);
        a.p.punto.setAttribute("cx", a.x);
        a.p.punto.setAttribute("cy", a.y);
        const tenue = seleccion !== null && seleccion !== a.p.i;
        a.p.boton.classList.toggle("tenue", tenue);
        a.p.linea.classList.toggle("tenue", tenue);
        a.p.punto.classList.toggle("tenue", tenue);
        a.p.linea.classList.toggle("activa", seleccion === a.p.i);
      }
    }
  }

  const promesa = cargar().catch((error) => {
    console.error(error);
    if (destruido) return;
    elemento.classList.add("con-error");
    elemento.append(el("p", "aviso-lamina", `No se pudo mostrar el modelo 3D «${nombre}». Revisa que exista modelos/${nombre}.js y que el navegador tenga WebGL.`));
  });

  return {
    elemento,
    alternar() { fijar(!abierto, null); },
    armar(inmediato) { fijar(false, null, inmediato); },
    desarmar(inmediato) { fijar(true, null, inmediato); },
    mostrarPieza(nombrePieza, inmediato) {
      const aplicarlo = () => {
        const p = piezas.find((x) => x.nombre === nombrePieza);
        fijar(true, p ? p.i : null, inmediato);
      };
      if (listo) return aplicarlo();
      fijar(true, null, inmediato);
      const pedida = orden;
      promesa.then(() => listo && orden === pedida && aplicarlo());
    },
    entrar() { activo = true; arrancar(); },
    salir() { activo = false; cancelAnimationFrame(cuadro); },
    destruir() {
      destruido = true;
      activo = false;
      cancelAnimationFrame(cuadro);
      controles?.dispose();
      escena?.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material ?? []].flat()) {
          for (const t of Object.values(m)) if (t?.isTexture && t !== entorno) t.dispose();
          m.dispose();
        }
        o.shadow?.dispose();
      });
      renderer?.renderLists.dispose();
    },
  };
}
