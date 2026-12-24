// Robot diferencial construido por código. Unidades propias; el piso está en y = 0 y el frente mira a +z.
export const meta = { nombre: "Robot diferencial", descripcion: "Base móvil de dos ruedas con LiDAR, computadora y batería." };

const MEDIO = Math.PI / 2;

export function crear({ THREE, RoundedBoxGeometry, colores }) {
  const mat = (color, roughness = 0.5, metalness = 0, extra = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

  const aluminio = mat(0xc3c9d1, 0.34, 0.85);
  const aluminioOscuro = mat(0x59616d, 0.42, 0.8);
  const acero = mat(0xe4e7ea, 0.22, 1);
  const goma = mat(0x17181b, 0.88, 0);
  const plastico = mat(0x23272e, 0.55, 0.05);
  const plasticoBrillo = mat(0x0d1014, 0.12, 0.4);
  const negro = mat(0x08090b, 0.7, 0);
  const oro = mat(0xd9a93f, 0.3, 1);
  const rojo = mat(0xb8261f, 0.5, 0);
  const amarillo = mat(0xe9b21e, 0.45, 0);
  const acento = mat(colores.acento, 0.4, 0.1, { emissive: colores.acento.clone().multiplyScalar(0.12) });

  const poner = (padre, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    m.receiveShadow = true;
    padre.add(m);
    return m;
  };
  const caja = (p, w, h, d, r, material, x, y, z, ry = 0) =>
    poner(p, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), material, x, y, z, 0, ry);
  const cil = (p, r, h, material, x, y, z, seg = 32, rx = 0, rz = 0) =>
    poner(p, new THREE.CylinderGeometry(r, r, h, seg), material, x, y, z, rx, 0, rz);

  // Tornillo de cabeza hexagonal interior apoyado en y.
  const tornillo = (p, x, y, z, r = 0.042) => {
    cil(p, r, 0.022, acero, x, y + 0.011, z, 24);
    cil(p, r * 0.48, 0.008, negro, x, y + 0.0235, z, 6);
  };

  // Placa de esquinas redondeadas con agujeros; queda entre y e y + alto.
  const placa = (p, ancho, largo, alto, y, material, agujeros) => {
    const w = ancho / 2, d = largo / 2, r = 0.2;
    const s = new THREE.Shape();
    s.moveTo(-w + r, -d);
    s.lineTo(w - r, -d); s.absarc(w - r, -d + r, r, -MEDIO, 0, false);
    s.lineTo(w, d - r); s.absarc(w - r, d - r, r, 0, MEDIO, false);
    s.lineTo(-w + r, d); s.absarc(-w + r, d - r, r, MEDIO, Math.PI, false);
    s.lineTo(-w, -d + r); s.absarc(-w + r, -d + r, r, Math.PI, Math.PI + MEDIO, false);
    for (const [x, z, radio = 0.04] of agujeros) {
      const h = new THREE.Path();
      h.absarc(x, -z, radio, 0, Math.PI * 2, true);
      s.holes.push(h);
    }
    const bisel = 0.012;
    const geo = new THREE.ExtrudeGeometry(s, { depth: alto - bisel * 2, bevelThickness: bisel, bevelSize: bisel, bevelOffset: -bisel, bevelSegments: 2, curveSegments: 20 });
    geo.rotateX(-MEDIO);
    return poner(p, geo, material, 0, y + bisel, 0);
  };

  // Sin DOM (al validar con Node) se omite el dibujo y quedan las piezas.
  const textura = (ancho, alto, pintar) => {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = ancho; c.height = alto;
    pintar(c.getContext("2d"), ancho, alto);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const pcb = (p, w, d, y, x, z, semilla) => {
    const mapa = textura(512, Math.round(512 * d / w), (g, W, H) => {
      let n = semilla;
      const azar = () => (n = (n * 16807) % 2147483647) / 2147483647;
      g.fillStyle = "#0d4a30"; g.fillRect(0, 0, W, H);
      g.strokeStyle = "#2c7a52"; g.lineWidth = 3;
      for (let i = 0; i < 46; i++) {
        let px = azar() * W, py = azar() * H;
        g.beginPath(); g.moveTo(px, py);
        px += (azar() - 0.5) * 160; g.lineTo(px, py);
        const t = (azar() - 0.5) * 70; g.lineTo(px + t, py + t);
        g.stroke();
      }
      g.fillStyle = "#c9a54a";
      for (let i = 0; i < 90; i++) g.fillRect(azar() * W, azar() * H, 6, 6);
      g.strokeStyle = "#cfe6d8"; g.lineWidth = 2; g.strokeRect(12, 12, W - 24, H - 24);
    });
    const verde = mat(0x0d4a30, 0.5, 0.1);
    const cara = mat(0xffffff, 0.48, 0.1, { map: mapa });
    poner(p, new THREE.BoxGeometry(w, 0.03, d), [verde, verde, cara, verde, verde, verde], x, y + 0.015, z);
  };
  // Separadores cortos que sostienen una tarjeta: la tarjeta no flota.
  const patas = (p, w, d, y, alto, x, z) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      cil(p, 0.028, alto, oro, x + sx * (w / 2 - 0.05), y + alto / 2, z + sz * (d / 2 - 0.05), 6);
      tornillo(p, x + sx * (w / 2 - 0.05), y + alto + 0.03, z + sz * (d / 2 - 0.05), 0.028);
    }
  };

  const grupo = new THREE.Group();
  const piezas = [];
  const pieza = (nombre, detalle, desarmada, ancla) => {
    const objeto = new THREE.Group();
    grupo.add(objeto);
    piezas.push({ nombre, detalle, objeto, desarmada, ancla });
    return objeto;
  };

  // --- LiDAR ---
  const lidar = pieza("LiDAR", "Mide distancias alrededor del robot y las publica en /scan.", [0, 2.75, -0.1]);
  const LZ = -0.42;
  cil(lidar, 0.3, 0.07, aluminioOscuro, 0, 1.325, LZ, 48);
  cil(lidar, 0.36, 0.14, plastico, 0, 1.43, LZ, 64);
  poner(lidar, new THREE.TorusGeometry(0.352, 0.014, 10, 72), acento, 0, 1.5, LZ, MEDIO);
  const vidrio = mat(0x1b2733, 0.06, 0.5, { transparent: true, opacity: 0.42, depthWrite: false });
  poner(lidar, new THREE.CylinderGeometry(0.325, 0.325, 0.18, 64, 1, true), vidrio, 0, 1.59, LZ).castShadow = false;
  for (const a of [0.8, 2.9, 5.0]) cil(lidar, 0.014, 0.18, plastico, Math.sin(a) * 0.318, 1.59, LZ + Math.cos(a) * 0.318, 10);
  const cabezal = new THREE.Group();
  cabezal.position.set(0, 1.59, LZ);
  lidar.add(cabezal);
  cil(cabezal, 0.17, 0.15, aluminioOscuro, 0, 0, 0, 40);
  caja(cabezal, 0.2, 0.1, 0.1, 0.025, negro, 0, 0, 0.16);
  cil(cabezal, 0.033, 0.03, plasticoBrillo, -0.045, 0, 0.215, 24, MEDIO);
  cil(cabezal, 0.033, 0.03, rojo, 0.045, 0, 0.215, 24, MEDIO);
  cil(lidar, 0.345, 0.05, plastico, 0, 1.705, LZ, 64);
  cil(lidar, 0.3, 0.025, plasticoBrillo, 0, 1.742, LZ, 64);
  for (const a of [0.79, 2.36, 3.93, 5.5]) tornillo(lidar, Math.sin(a) * 0.22, 1.752, LZ + Math.cos(a) * 0.22, 0.03);

  // --- Computadora de placa única ---
  const compu = pieza("Computadora", "Ejecuta los nodos de ROS2 que leen los sensores y deciden.", [0, 2.3, 0.45]);
  const CZ = 0.4;
  patas(compu, 0.92, 0.62, 1.29, 0.05, 0, CZ);
  pcb(compu, 0.92, 0.62, 1.34, 0, CZ, 7);
  caja(compu, 0.25, 0.03, 0.25, 0.008, negro, -0.1, 1.385, CZ);
  caja(compu, 0.27, 0.025, 0.27, 0.006, aluminio, -0.1, 1.41, CZ);
  for (let i = 0; i < 8; i++) caja(compu, 0.014, 0.085, 0.27, 0.005, aluminio, -0.219 + i * 0.034, 1.46, CZ);
  for (const [z, color] of [[-0.17, plasticoBrillo], [0.04, plasticoBrillo]]) {
    caja(compu, 0.17, 0.13, 0.17, 0.012, acero, 0.385, 1.435, CZ + z);
    caja(compu, 0.012, 0.035, 0.12, 0.003, negro, 0.471, 1.465, CZ + z);
    caja(compu, 0.012, 0.035, 0.12, 0.003, color, 0.471, 1.41, CZ + z);
  }
  caja(compu, 0.19, 0.12, 0.15, 0.012, acero, 0.375, 1.43, CZ + 0.225);
  caja(compu, 0.012, 0.075, 0.1, 0.003, negro, 0.471, 1.43, CZ + 0.225);
  caja(compu, 0.55, 0.035, 0.045, 0.006, negro, -0.12, 1.388, CZ - 0.27);
  for (let i = 0; i < 18; i++) cil(compu, 0.006, 0.05, oro, -0.375 + i * 0.03, 1.425, CZ - 0.27, 6);
  for (const [x, z] of [[-0.34, 0.14], [-0.34, -0.06], [0.14, 0.17], [0.14, -0.12]])
    caja(compu, 0.085, 0.03, 0.065, 0.006, negro, x, 1.385, CZ + z);
  cil(compu, 0.035, 0.07, aluminio, -0.36, 1.405, CZ + 0.24);

  // --- Placa superior y sus separadores ---
  const superior = pieza("Placa superior", "Sostiene el LiDAR y la computadora sobre cuatro separadores.", [0, 1.75, 0]);
  const postes = [[-0.62, -0.82], [0.62, -0.82], [-0.62, 0.82], [0.62, 0.82]];
  const ranuras = [];
  for (const x of [-0.56, 0.56]) for (let z = -0.45; z <= 0.46; z += 0.18) ranuras.push([x, z, 0.035]);
  placa(superior, 1.46, 1.9, 0.07, 1.22, aluminio, ranuras);
  for (const [x, z] of postes) {
    cil(superior, 0.058, 0.52, oro, x, 0.96, z, 6);
    cil(superior, 0.068, 0.035, acero, x, 0.718, z, 6);
    tornillo(superior, x, 1.29, z, 0.05);
  }

  // --- Batería ---
  const bateria = pieza("Batería", "Alimenta motores y electrónica; su nivel puede publicarse en un tópico.", [0, 1.12, -0.55]);
  caja(bateria, 0.96, 0.24, 0.56, 0.07, mat(0x2b3242, 0.45, 0.15), 0, 0.82, -0.45);
  caja(bateria, 0.2, 0.248, 0.566, 0.02, acento, -0.16, 0.82, -0.45);
  caja(bateria, 0.04, 0.248, 0.566, 0.008, acento, 0.02, 0.82, -0.45);
  caja(bateria, 0.13, 0.09, 0.1, 0.015, amarillo, 0.42, 0.93, -0.09);
  for (const [dx, m] of [[-0.03, rojo], [0.03, negro]]) {
    const curva = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.3 + dx, 0.93, -0.3), new THREE.Vector3(0.31 + dx, 1.02, -0.2),
      new THREE.Vector3(0.42 + dx, 0.99, -0.13),
    ]);
    poner(bateria, new THREE.TubeGeometry(curva, 24, 0.018, 8), m);
  }

  // --- Controlador de motores ---
  const control = pieza("Controlador de motores", "Convierte la orden de velocidad de /cmd_vel en potencia para cada motor.", [0, 1.12, 0.55]);
  const DZ = 0.48;
  patas(control, 0.78, 0.5, 0.7, 0.05, 0, DZ);
  pcb(control, 0.78, 0.5, 0.75, 0, DZ, 31);
  caja(control, 0.2, 0.05, 0.16, 0.008, negro, 0, 0.805, DZ);
  for (let i = 0; i < 6; i++) caja(control, 0.022, 0.15, 0.17, 0.005, aluminioOscuro, -0.075 + i * 0.03, 0.9, DZ);
  for (const x of [-0.3, 0.3]) {
    caja(control, 0.12, 0.1, 0.24, 0.012, mat(0x1d6a86, 0.55), x, 0.83, DZ);
    for (const z of [-0.06, 0.06]) tornillo(control, x, 0.88, DZ + z, 0.03);
    cil(control, 0.042, 0.11, aluminio, x * 0.62, 0.835, DZ - 0.14);
    cil(control, 0.042, 0.11, aluminio, x * 0.62, 0.835, DZ + 0.14);
  }

  // --- Chasis base ---
  const base = pieza("Chasis base", "Placa inferior: aquí se fijan motores, rueda loca y batería.", [0, 0.62, 0]);
  const huecos = postes.map(([x, z]) => [x, z, 0.04]);
  for (const z of [-0.86, 0.86]) for (const x of [-0.3, -0.1, 0.1, 0.3]) huecos.push([x, z, 0.035]);
  placa(base, 1.48, 2.0, 0.08, 0.62, aluminio, huecos);
  for (const x of [-0.66, 0.66]) for (const z of [0.12, 0.38]) tornillo(base, x, 0.7, z, 0.035);
  caja(base, 0.34, 0.05, 0.035, 0.012, acento, 0, 0.66, 1.0);

  // --- Motorreductores ---
  const motores = pieza("Motorreductores", "Giran cada rueda por separado; así el robot avanza y dobla.", [0, 0, 0], [0.56, 0.49, 0.4]);
  const MZ = 0.25, EJE = 0.48;
  for (const s of [-1, 1]) {
    caja(motores, 0.34, 0.26, 0.3, 0.045, amarillo, s * 0.56, 0.49, MZ);
    for (const x of [0.45, 0.67]) cil(motores, 0.022, 0.012, acero, s * x, 0.49, MZ + 0.153, 12, MEDIO);
    cil(motores, 0.115, 0.3, aluminio, s * 0.24, EJE, MZ, 40, 0, MEDIO);
    cil(motores, 0.122, 0.035, aluminioOscuro, s * 0.372, EJE, MZ, 40, 0, MEDIO);
    cil(motores, 0.07, 0.04, negro, s * 0.075, EJE, MZ, 32, 0, MEDIO);
    cil(motores, 0.075, 0.035, acero, s * 0.745, EJE, MZ, 32, 0, MEDIO);
    cil(motores, 0.042, 0.24, acero, s * 0.87, EJE, MZ, 20, 0, MEDIO);
  }

  // --- Ruedas ---
  const RADIO = 0.48, ANCHO = 0.22;
  const llanta = () => {
    const perfil = [[0.33, -0.095], [0.39, -0.11], [0.435, -0.11], [0.462, -0.101], [0.476, -0.088]];
    for (let i = 0; i <= 28; i++) perfil.push([RADIO, -0.082 + (0.164 * i) / 28]);
    perfil.push([0.476, 0.088], [0.462, 0.101], [0.435, 0.11], [0.39, 0.11], [0.33, 0.095], [0.33, -0.095]);
    const geo = new THREE.LatheGeometry(perfil.map(([r, y]) => new THREE.Vector2(r, y)), 336);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r < 0.47) continue;
      const fase = (Math.atan2(x, z) / (Math.PI * 2)) * 28 + Math.abs(y) * 7;
      const surco = fase - Math.floor(fase) < 0.3 || Math.abs(y) < 0.01;
      if (surco) pos.setXYZ(i, x * (1 - 0.024 / r), y, z * (1 - 0.024 / r));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const rueda = (nombre, detalle, s) => {
    const p = pieza(nombre, detalle, [s * 0.85, 0, 0]);
    const eje = new THREE.Group();
    eje.position.set(s * 0.98, EJE, MZ);
    eje.rotation.z = -s * MEDIO; // +y local apunta hacia afuera
    p.add(eje);
    poner(eje, llanta(), goma);
    const aro = [[0.27, -0.085], [0.335, -0.095], [0.335, 0.095], [0.3, 0.105], [0.27, 0.08], [0.27, -0.085]];
    poner(eje, new THREE.LatheGeometry(aro.map(([r, y]) => new THREE.Vector2(r, y)), 72), aluminio);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      caja(eje, 0.075, 0.045, 0.22, 0.018, aluminio, Math.sin(a) * 0.18, 0.03, Math.cos(a) * 0.18, a);
    }
    cil(eje, 0.11, ANCHO * 0.82, aluminioOscuro, 0, 0, 0, 40);
    cil(eje, 0.075, 0.03, acero, 0, 0.098, 0, 32);
    tornillo(eje, 0, 0.11, 0, 0.038);
    poner(eje, new THREE.TorusGeometry(0.303, 0.007, 8, 72), acento, 0, 0.103, 0, MEDIO);
  };
  // El frente mira a +z, así que la izquierda del robot queda en +x.
  rueda("Rueda izquierda", "Si gira más lenta que la derecha, el robot dobla a la izquierda.", 1);
  rueda("Rueda derecha", "Junto con la izquierda define la velocidad y el giro del robot.", -1);

  // --- Rueda loca ---
  const loca = pieza("Rueda loca", "Tercer apoyo sin motor: rueda libre hacia cualquier lado.", [0, 0, -0.75]);
  const RZ = -0.72;
  poner(loca, new THREE.SphereGeometry(0.14, 40, 24), acero, 0, 0.14, RZ);
  const copa = [[0.147, 0.14], [0.19, 0.15], [0.19, 0.29], [0.13, 0.33], [0, 0.33]];
  poner(loca, new THREE.LatheGeometry(copa.map(([r, y]) => new THREE.Vector2(r, y)), 56), plastico, 0, 0, RZ);
  cil(loca, 0.09, 0.26, aluminioOscuro, 0, 0.455, RZ, 32);
  caja(loca, 0.44, 0.04, 0.3, 0.015, aluminioOscuro, 0, 0.6, RZ);
  for (const x of [-0.17, 0.17]) cil(loca, 0.03, 0.015, acero, x, 0.575, RZ, 6);

  return {
    grupo,
    piezas,
    camara: { posicion: [3.3, 3.0, 5.4], mira: [0, 0.85, 0] },
    animar(t) { cabezal.rotation.y = t * 3.2; },
  };
}
