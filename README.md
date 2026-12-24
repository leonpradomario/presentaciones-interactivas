# Presentaciones interactivas

Pídele una presentación a tu agente de IA y recibe una donde la sala participa: modelos 3D que se desarman al tocarlos y encuestas que se responden desde el celular.

![El robot de la demo se desarma en piezas con su nombre](docs/portada.png)

No es otro generador de diapositivas. Primero te propone un boceto, tú escribes tus comentarios encima de cada lámina y recién después construye. No tienes que editar nada a mano.

**Estado: EN PROGRESO.** Ya puedes usarlo; falta pulir y agregar tipos de lámina.

## Pruébalo

Necesitas [Node.js](https://nodejs.org/) 18 o superior. No hay nada más que instalar.

```bash
git clone https://github.com/leonpradomario/presentaciones-interactivas.git
cd presentaciones-interactivas
node servidor.mjs
```

Abre `http://localhost:4321/p/demo-ros2` y avanza con la flecha →. En la tercera lámina, toca el robot.

## Crea la tuya

Abre la carpeta con [Claude Code](https://claude.com/claude-code) y pide lo que necesitas:

> Hazme una presentación de 10 minutos sobre cómo funciona una bomba centrífuga, para estudiantes de segundo año.

El agente trabaja en tres etapas:

1. **Fuentes.** Te pregunta dónde está tu información: una carpeta, un documento, un enlace. Si no tienes nada, investiga en internet y anota de dónde salió cada dato. También te pregunta si ya tienes un estilo; si no, te recomienda uno.
2. **Boceto.** Te abre una página con la propuesta de cada lámina: qué dice, qué modelo 3D usaría, qué le preguntaría a la sala. Escribes tus comentarios ahí mismo, marcas qué va y qué no, y los envías.
3. **Construcción.** Arma la presentación con tus comentarios y tus fotos. ¿Algo no te convence? Presiona `N` sobre la lámina, escribe qué cambiar y lo corrige.

![La página del boceto, con un comentario escrito en una lámina](docs/boceto.png)

Con otros agentes que lean `AGENTS.md` debería funcionar igual, pero solo lo he probado con Claude Code.

## Durante la presentación

| Tecla | Qué hace |
|---|---|
| `→` o espacio | Avanza |
| `←` | Retrocede |
| `F` | Pantalla completa |
| `D` | Desarma o arma el modelo |
| `N` | Abre las notas de la lámina |

El modelo también responde al dedo y al mouse: arrástralo para girarlo y tócalo para desarmarlo. Ya desarmado, toca una pieza para ver qué hace.

### La encuesta

La lámina muestra un código QR. La gente lo escanea, vota y las barras suben en vivo. No hay cuentas, no se piden nombres y los votos se borran al cerrar el servidor.

- El celular y la laptop tienen que estar **en la misma red Wi-Fi**.
- Algunas redes de empresas y universidades no dejan que los dispositivos se vean entre sí. Pruébalo antes en la sala. Si falla, comparte internet desde un celular y conecta todo ahí.
- Si tu computadora pregunta si Node puede recibir conexiones, acepta: sin eso, los celulares no llegan.
- Cuenta un voto por celular, pero no es a prueba de trampas. No la uses para elecciones ni para calificar.

## Tu información se queda contigo

- La presentación corre en tu computadora y funciona sin internet.
- Desde la red solo se puede abrir la página de votación. Tu boceto, tus notas y tus láminas solo se ven en tu laptop.
- Tus presentaciones y sus modelos quedan fuera de git, así que no se suben por accidente si haces un fork.
- Lo que le des a leer al agente sí lo procesa el servicio de IA que uses. Revisa sus condiciones antes de darle información confidencial.

## Qué hay en el repositorio

```
presentaciones-interactivas/
├── .claude/skills/presentacion-interactiva/   Las instrucciones del agente
├── servidor.mjs        Sirve las páginas y recibe los votos
├── nucleo/             El motor: láminas, boceto, votación y estilos
├── modelos/            Un archivo por modelo 3D, hecho con código
├── herramientas/       Crear, validar y leer comentarios
└── presentaciones/     Una carpeta por presentación
```

## Lo que todavía no hace

- Exportar a PowerPoint o PDF.
- Encuestas por internet, para público que no está en la sala.
- Láminas con video generado por IA. Próximamente.

Si algo falla o tienes una idea, abre un issue.

## Licencia

[MIT](LICENSE). Las librerías y tipografías incluidas conservan la suya: están en [CREDITOS.md](CREDITOS.md).
