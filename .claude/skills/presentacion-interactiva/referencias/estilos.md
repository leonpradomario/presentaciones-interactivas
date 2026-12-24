# Elegir el estilo

Pregunta primero si el usuario ya tiene uno. Si no, recomienda según la sala:

| Estilo | Cuándo |
|---|---|
| `noche` | Sala a oscuras, pantalla grande, escenario, o si se va a grabar en video |
| `papel` | Sala iluminada, proyector débil, sustentación, contexto formal |
| `pizarra` | Clase, taller, público escolar, tono cercano |

El usuario puede cambiarlo en la página del boceto. Lo que elija ahí manda sobre tu recomendación.

## Estilo propio

Si tiene manual de marca, plantilla o logo, copia `nucleo/estilos/noche.css` o `papel.css` (el que se parezca más en luz) a `presentaciones/<slug>/estilo.css`, cambia los valores y pon `"estilo": "propio"` en `contenido.json`.

- Conserva todos los nombres de variables.
- Saca los colores del manual, de su web o de su logo. No los calcules a ojo si puedes medirlos.
- Un color de marca rara vez sirve para texto: úsalo en `--acento` y deja `--texto` casi negro o casi blanco.
- Tipografías: las del sistema o las incluidas (Archivo y Bitter). Si trae la suya, copia el archivo a `medios/` y decláralo con `@font-face`, siempre que su licencia lo permita.
- `node herramientas/validar.mjs <slug>` mide el contraste y falla si no se va a leer.
