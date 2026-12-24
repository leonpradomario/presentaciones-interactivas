# Formato de los archivos

## `boceto.json`

```json
{
  "titulo": "Cómo decide un robot",
  "publico": "Estudiantes de primer año",
  "minutos": 8,
  "idea": "Un robot es un grupo de programas que conversan.",
  "estilo": { "recomendado": "noche", "motivo": "El auditorio se presenta a oscuras." },
  "fuentes": [
    { "id": "f1", "titulo": "Documentación de ROS2 Humble", "donde": "https://docs.ros.org/en/humble/", "fecha": "2026-12" }
  ],
  "preguntas": ["¿El público ya programó antes?"],
  "etapas": [
    {
      "id": "apertura",
      "nombre": "Apertura",
      "proposito": "Que la sala vea el robot antes de oír una definición.",
      "laminas": [
        {
          "id": "robot",
          "tipo": "modelo3d",
          "titulo": "Esto es todo lo que lleva dentro",
          "mensaje": "Cada pieza del robot tiene un programa que la atiende.",
          "contenido": ["LiDAR", "Computadora", "Motores"],
          "propuesta": "Un robot de dos ruedas que gira. Al tocarlo se separa en diez piezas y se recorren tres.",
          "segundos": 60,
          "fuentes": ["f1"],
          "falta": "Una foto de tu robot, si tienes"
        }
      ]
    }
  ]
}
```

`fuentes`, `preguntas` y `falta` se omiten si no hacen falta. Los `id` van en minúsculas con guiones, no se repiten y **no cambian** entre el boceto y la presentación.

## `contenido.json`

```json
{ "titulo": "Cómo decide un robot", "autor": "Tu nombre", "estilo": "noche", "laminas": [] }
```

`autor` es opcional: aparece en la portada. Toda lámina lleva `id` y `tipo`. Son opcionales `apoyo` (lo que dirá el presentador; no se proyecta) y `fuente` (pie de lámina).

| `tipo` | Para qué | Campos |
|---|---|---|
| `portada` | Abrir | `titulo`, `bajada`, `modelo` (opcional, gira de fondo) |
| `texto` | Una afirmación que debe quedar | `titulo`, `cuerpo` (opcional: un texto, o una lista de dos, que sale en columnas) |
| `pasos` | Un proceso que tiene orden de verdad | `titulo`, `pasos`: 2 a 5 de `{ "titulo", "detalle" }` |
| `datos` | De 1 a 4 cifras | `titulo`, `cifras`: `{ "valor", "unidad" (opcional), "etiqueta", "origen": "dato" o "supuesto" }` |
| `imagen` | Foto o video propio | `archivo`, `alt`, `titulo`, `encaje` (`cubrir` o `contener`), `credito` |
| `modelo3d` | Mostrar cómo está hecho algo | `titulo`, `modelo`, `recorrido` (nombres de piezas, en orden) |
| `encuesta` | Que la sala opine | `pregunta`, `opciones` (2 a 6) |
| `cierre` | Terminar | `titulo`, `bajada`, `enlace` (se muestra también como QR) |

Un `valor` numérico cuenta hacia arriba al aparecer: escribe `"valor": 34, "unidad": "m"`, no `"34 m"`.

### Del boceto a la presentación

El boceto describe; el contenido es lo que se proyecta. No todo pasa tal cual:

| En el boceto | En la presentación |
|---|---|
| `titulo` | `titulo`, y en una encuesta, `pregunta` |
| `contenido` | Según el tipo: `cuerpo`, `bajada`, `pasos`, `opciones`, `recorrido` o `cifras` |
| `mensaje` | No se proyecta: es la base de `apoyo` |
| `propuesta`, `segundos`, `falta` | No pasan |
| `fuentes` | `fuente`, escrita para que se lea: «KSB, léxico de bombas» |

## Cuánto texto entra

Se lee desde la última fila. Título: hasta 70 caracteres. Cuerpo: hasta 220. Opción de encuesta: hasta 40. Lo que no entre va en `apoyo` o en otra lámina. El validador avisa cuando te pasas.
