# Plan del proyecto Diamnote

Diamnote se desarrolla en fases verificables. Una fase posterior no comienza hasta que el usuario la autorice.

## Fase 0 — Preparación y arquitectura

Base Tauri 2 con React, TypeScript estricto, Vite, Tailwind, pnpm, SQLite, pruebas y documentación. Define capas, scripts, seguridad mínima, migraciones y una identidad visual inicial.

**Criterio de salida:** el frontend compila, la aplicación nativa puede inicializar SQLite y las verificaciones disponibles están documentadas.

## Fase 1A — Núcleo local de notas

Notas Markdown recuperables, índice SQLite, carpetas, búsqueda, favoritos, recientes, papelera, editor seguro con autoguardado, temas y diseño responsive.

**Dependencia:** Fase 0. **Riesgo principal:** coordinar archivo e índice sin perder la versión anterior; se mitiga con escritura temporal, respaldo y transacción.

### Fase 1A.1 — Editor visual local

Ampliación autorizada del editor con barra de formato, destacados, alineación, bloques visuales e imágenes incrustadas. Toda modificación produce Markdown legible y las imágenes permanecen dentro de la bóveda local.

Esta ampliación no incluye una biblioteca general de archivos, PDF, cursos ni sincronización.

### Fase 1A.2 — Edición visual enriquecida

Sustituye la edición de código Markdown por un documento visual temporal con Tiptap/ProseMirror. Añade formatos persistentes, cinta agrupada, tareas clicables e imágenes redimensionables/alineables, manteniendo Markdown como formato guardado.

También corrige el ejecutable de Windows para iniciarse como aplicación gráfica sin consola. No añade colaboración, nube ni un formato propietario.

### Fase 1A.3 — Pulido integral del editor

Corrige el alcance de los comandos para que títulos, alineación y listas operen sobre el bloque del cursor o la selección explícita. Completa la cinta con subrayado, tachado, enlaces, limpieza de formato, H3, justificado, advertencias, separadores y tablas Markdown editables.

Mantiene fuera de alcance la grabación de voz, que se diseñará con los adjuntos de Fase 3, y la transcripción automática, reservada para la Fase 6.

### Fase 1A.4 — Personalización, papel e índice

Corrige la altura del papel para que crezca con la nota y mejora el contraste del espacio de trabajo. Añade color de texto/destacado, temas de tabla y separador, índice navegable, conteos y plegado visual de secciones sin modificar el Markdown subyacente.

Mantiene fuera de alcance cualquier interfaz de IA simulada: una experiencia de IA real continúa reservada para la Fase 6.

## Fase 1B — Mi cerebro

Grafo visual jerárquico derivado de notas y carpetas, con adaptador independiente de la biblioteca visual y posiciones persistentes.

**No autorizada todavía.** Depende de una Fase 1A estable.

## Fases posteriores

1. **Fase 2 — Google Drive:** respaldo y sincronización offline mediante un proveedor desacoplado, con resolución conservadora de conflictos.
2. **Fase 3 — Cursos y adjuntos:** biblioteca general de cursos, módulos, recursos, PDF, imágenes y certificados. La inserción local básica de imágenes ya existe desde Fase 1A.1.
3. **Fase 4 — Conocimiento conectado:** enlaces internos, backlinks, etiquetas y relaciones manuales.
4. **Fase 5 — Distribución y robustez:** instaladores, Android, migraciones, recuperación y diagnóstico.
5. **Fase 6 — Inteligencia artificial:** procesamiento opcional con fuentes, privacidad y confirmación humana.

## Riesgos transversales

- Diferencias del sistema de archivos entre plataformas.
- Compilación móvil dependiente de SDK y toolchains externos.
- Escala de búsqueda y grafo a partir de miles de notas.
- Conflictos de sincronización entre dispositivos.
- Accesibilidad del editor y de futuras visualizaciones táctiles.
