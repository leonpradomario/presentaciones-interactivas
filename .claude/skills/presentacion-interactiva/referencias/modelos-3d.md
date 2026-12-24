# Construir un modelo que se desarma

Un modelo es un archivo en `modelos/` que arma un objeto por código con three.js. El motor pone la luz, la cámara, el giro, las etiquetas y la animación: tú solo describes las piezas.

```js
export const meta = { nombre: "Nombre del objeto", descripcion: "Qué es" };

export function crear({ THREE, RoundedBoxGeometry, colores }) {
  const grupo = new THREE.Group();
  const tapa = new THREE.Mesh(
    new RoundedBoxGeometry(1.6, 0.12, 1.1, 4, 0.05),
    new THREE.MeshStandardMaterial({ color: "#8b96a5", metalness: 0.7, roughness: 0.35 })
  );
  tapa.position.set(0, 0.9, 0);
  grupo.add(tapa);

  return {
    grupo,
    piezas: [
      { nombre: "Tapa", detalle: "Protege el interior del polvo.", objeto: tapa, desarmada: [0, 1.1, 0] },
    ],
    camara: { posicion: [3.2, 2.2, 3.6], mira: [0, 0.6, 0] },
    animar(t) {}, // opcional: algo que gire o se mueva; t en segundos
  };
}
```

## Medidas

- Armado, cabe en una esfera de radio 1,5 alrededor del origen y se apoya en `y = 0`.
- `desarmada` es cuánto se mueve la pieza desde su lugar, no su posición final.
- `giro` (opcional) la rota al salir, en radianes. Úsalo poco.
- `ancla` (opcional) es el punto `[x, y, z]`, relativo a la pieza, donde termina la línea de su etiqueta. Sirve cuando el centro de la pieza cae en un hueco.

## Cómo se ve bien

1. **Empieza por las proporciones reales.** Busca fotos o medidas del objeto antes de escribir geometría.
2. **De 5 a 10 piezas.** Agrupa lo que sale junto (una rueda con su llanta) en un `THREE.Group`.
3. **Un eje principal de desarme.** Lo que está encima sale hacia arriba, en el orden en que se armaría; lo lateral, hacia los lados. Las piezas no se atraviesan ni quedan una detrás de otra.
4. **Ninguna caja con canto vivo.** Usa `RoundedBoxGeometry`, o `ExtrudeGeometry` con `bevelEnabled`. El borde que refleja luz es lo que hace que parezca real.
5. **Detalle donde se mira:** tornillos, ranuras, conectores. Repítelos con `InstancedMesh`.
6. **Materiales distintos entre sí.** Goma: `roughness` 0,9. Aluminio: `metalness` 0,8 y `roughness` 0,35. Plástico: `metalness` 0. Guarda `colores.acento` para la pieza de la que se habla.
7. **Los nombres que usaría quien lo repara,** y un `detalle` de una frase (90 caracteres como máximo) que diga para qué sirve.

## Comprobar

`node herramientas/validar.mjs <slug>` revisa que el modelo cargue y que el `recorrido` nombre piezas que existen. Que se vea bien solo se comprueba mirándolo: armado, desarmado y girado. Busca piezas que floten, se atraviesen o queden tapadas.

No copies modelos de internet sin una licencia que lo permita. Evita los logos de marcas.
