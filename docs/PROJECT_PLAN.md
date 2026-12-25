# Plan del proyecto Diamnote

Diamnote se desarrolló en fases. En diciembre de 2026 el usuario autorizó completar la versión 2, que reúne casi todas las que faltaban.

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

## Versión 2.0 — Mi cerebro

| Fase original               | Qué se hizo                                                 | Qué quedó fuera                      |
| --------------------------- | ----------------------------------------------------------- | ------------------------------------ |
| 1B — Mi cerebro             | Mapa completo con posiciones guardadas                      |                                      |
| 2 — Google Drive            | Copias en una carpeta de Drive                              | Conexión directa y sincronización    |
| 3 — Cursos y adjuntos       | Cursos, módulos, lecciones, archivos y visor                | Grabación de voz                     |
| 4 — Conocimiento conectado  | Enlaces, enlaces recibidos y etiquetas                      | Relaciones manuales sin texto        |
| 5 — Robustez                | Migraciones, recuperación, copias, importación e instalador | Android y firma del instalador       |
| 6 — Inteligencia artificial | Preguntas con citas y confirmación                          | Transcripción y conexiones sugeridas |

## Lo que podría venir

1. Probar la IA con una clave real y ajustar según el uso.
2. Repaso con tarjetas a partir de las notas.
3. Notas de voz.
4. Sincronización entre equipos.
5. Android.

## Riesgos transversales

- Diferencias del sistema de archivos entre plataformas.
- Compilación móvil dependiente de SDK y toolchains externos.
- Escala del mapa a partir de miles de notas; medido solo hasta 600.
- Conflictos de sincronización entre dispositivos.
- Accesibilidad del editor y de futuras visualizaciones táctiles.
