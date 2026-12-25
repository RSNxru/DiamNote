# Mi cerebro

Mapa de cómo se une todo lo guardado.

## Significado

| Elemento  | De dónde sale                                    |
| --------- | ------------------------------------------------ |
| Nota      | Cada nota activa                                 |
| Curso     | Cada curso; absorbe su carpeta para no repetirla |
| Carpeta   | El árbol de carpetas                             |
| Etiqueta  | `#etiquetas` del texto y del panel               |
| Por crear | Un `[[enlace]]` a una nota que todavía no existe |
| Línea     | Un enlace, una pertenencia o una etiqueta        |

Los nodos con más conexiones se ven más grandes.

## Cómo se arma

```text
Notas + carpetas + cursos + etiquetas + enlaces
    ↓ buildGraph            src/application/knowledge.ts
Nodos y líneas
    ↓ Cerebro 3D            src/application/brain-layout.ts
    ↓ Plano (d3-force)      src/application/graph-layout.ts
Posiciones
    ↓ Three.js              src/components/brain/brain-scene.ts
Mapa
```

El mapa se recalcula siempre desde los datos. Solo se guardan las posiciones del modo plano; si se pierden, se ordena de nuevo.

## Las dos formas

| Forma      | Cómo se ubica cada cosa                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------ |
| Cerebro 3D | Lo conectado queda cerca y nada sale del cerebro. No se guarda nada: las mismas notas dan siempre el mismo cerebro |
| Plano      | Lo conectado queda cerca. Se puede arrastrar y recuerda el lugar                                                   |

Las dos usan la misma escena: íconos, conexiones con pulsos y rayos. La forma del cerebro no es un modelo descargado; se calcula con fórmulas en `brain-layout.ts`.

Con muchas notas, los íconos se achican y brillan menos para que no se amontonen.

Si el equipo no puede dibujar en 3D, se usa un mapa simple (`GraphCanvas.tsx`). Si Windows tiene desactivadas las animaciones, el cerebro no gira solo.

## Accesibilidad

El canvas no se puede recorrer con teclado, por eso al lado hay un buscador y una lista con los mismos elementos.

## Rendimiento

Medido el 25 de diciembre de 2026 en el equipo de desarrollo, con 600 notas ficticias (629 elementos y 1.189 conexiones): cerca de 166 cuadros por segundo y alrededor de un segundo de espera al abrir. Con miles de notas y en equipos más lentos no se ha medido.
