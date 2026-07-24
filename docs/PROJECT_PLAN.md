# Plan del proyecto Diamnote

Diamnote se desarrolla en fases verificables. Una fase posterior no comienza hasta que el usuario la autorice.

## Fase 0 — Preparación y arquitectura

Base Tauri 2 con React, TypeScript estricto, Vite, Tailwind, pnpm, SQLite, pruebas y documentación. Define capas, scripts, seguridad mínima, migraciones y una identidad visual inicial.

**Criterio de salida:** el frontend compila, la aplicación nativa puede inicializar SQLite y las verificaciones disponibles están documentadas.

## Fase 1A — Núcleo local de notas

Notas Markdown recuperables, índice SQLite, carpetas, búsqueda, favoritos, recientes, papelera, editor seguro con autoguardado, temas y diseño responsive.

**Dependencia:** Fase 0. **Riesgo principal:** coordinar archivo e índice sin perder la versión anterior; se mitiga con escritura temporal, respaldo y transacción.

## Fase 1B — Mi cerebro

Grafo visual jerárquico derivado de notas y carpetas, con adaptador independiente de la biblioteca visual y posiciones persistentes.

**No autorizada todavía.** Depende de una Fase 1A estable.

## Fases posteriores

1. **Fase 2 — Google Drive:** respaldo y sincronización offline mediante un proveedor desacoplado, con resolución conservadora de conflictos.
2. **Fase 3 — Cursos y adjuntos:** cursos, módulos, recursos, PDF, imágenes y certificados.
3. **Fase 4 — Conocimiento conectado:** enlaces internos, backlinks, etiquetas y relaciones manuales.
4. **Fase 5 — Distribución y robustez:** instaladores, Android, migraciones, recuperación y diagnóstico.
5. **Fase 6 — Inteligencia artificial:** procesamiento opcional con fuentes, privacidad y confirmación humana.

## Riesgos transversales

- Diferencias del sistema de archivos entre plataformas.
- Compilación móvil dependiente de SDK y toolchains externos.
- Escala de búsqueda y grafo a partir de miles de notas.
- Conflictos de sincronización entre dispositivos.
- Accesibilidad del editor y de futuras visualizaciones táctiles.
