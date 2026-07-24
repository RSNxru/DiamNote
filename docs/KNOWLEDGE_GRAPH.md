# Mi cerebro — diseño para Fase 1B

Esta función no está implementada en Fase 1A.

## Significado

- Carpeta raíz: área de conocimiento.
- Subcarpeta: rama.
- Nota: neurona.
- `contains`: relación jerárquica disponible en Fase 1B.

## Arquitectura prevista

```text
Note + Folder
    ↓
KnowledgeGraphService
    ↓ produce KnowledgeGraph
KnowledgeGraphRenderer (adaptador)
    ↓
biblioteca visual elegida tras una evaluación
```

Las interfaces de nodos, aristas, posición y servicio están en `src/domain/entities/knowledge-graph.ts`. La migración contiene `graph_positions`, pero ninguna posición visual será fuente del contenido.

## Regeneración y fallos

El grafo debe derivarse de la jerarquía y poder regenerarse. Crear/editar una nota seguirá funcionando aunque el renderizador falle. Las posiciones manuales son decoración recuperable, no conocimiento.

## Evaluaciones pendientes

- Biblioteca React mantenida con zoom, pan, tacto, nodos personalizados y accesibilidad.
- Diseño automático incremental y rendimiento con 1.000/10.000 nodos.
- Navegación de teclado y reducción de movimiento.
- Persistencia y reconstrucción de posiciones.
