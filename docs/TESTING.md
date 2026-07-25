# Pruebas y verificación

Fecha de la última ejecución: 24 de julio de 2026, Windows 10.0.19045 x64.

| Comando / comprobación                  | Resultado real | Observaciones                                                                 |
| --------------------------------------- | -------------- | ----------------------------------------------------------------------------- |
| `pnpm typecheck`                        | Aprobado       | TypeScript 6 estricto, sin errores.                                           |
| `pnpm lint`                             | Aprobado       | ESLint, 0 advertencias permitidas.                                            |
| `pnpm test:run`                         | Aprobado       | 7 archivos, 28 pruebas; bloques, colores, tablas, plegado y ciclo React.      |
| `pnpm build`                            | Aprobado       | Vite produjo `dist`; editor separado en carga diferida.                       |
| `pnpm peers check`                      | Aprobado       | Sin conflictos tras fijar TypeScript compatible.                              |
| Revisión visual escritorio              | Aprobado       | Composición, bienvenida, navegación y paleta ámbar.                           |
| Editor visual claro/oscuro              | Aprobado       | Papel cálido, cinta agrupada, índice, plegado, tablas y contraste revisados.  |
| Estado persistente de Negrita           | Aprobado       | El botón se activa junto al cursor y vuelve a desactivarse al pulsarlo.       |
| Revisión visual 390×844                 | Aprobado       | Cabecera, lista, FAB, barra inferior y safe areas.                            |
| Consola del navegador                   | Aprobado       | Sin errores ni advertencias.                                                  |
| `pnpm tauri info`                       | Aprobado       | Rust 1.97.1, Cargo 1.97.1, WebView2, MSVC 14.44 y Windows SDK 10.0.26100.     |
| `cargo fmt --check`                     | Aprobado       | Código Rust formateado.                                                       |
| `cargo clippy … -D warnings`            | Aprobado       | Todos los targets y features sin advertencias.                                |
| `cargo test`                            | Aprobado       | 6 pruebas: persistencia y validación segura de imágenes incluida.             |
| `pnpm tauri dev`                        | Aprobado       | La ventana nativa inició correctamente.                                       |
| Crear y guardar desde la ventana nativa | Aprobado       | “Prueba escritorio” quedó en Markdown y actualizó `diamnote.db`.              |
| Relanzar `target/release/diamnote.exe`  | Aprobado       | El proceso de producción inició correctamente usando los recursos incluidos.  |
| `pnpm tauri build`                      | Aprobado       | Generó ejecutable, MSI y NSIS para Windows x64.                               |
| `pnpm tauri build --bundles nsis`       | Aprobado       | Regeneró e instaló el editor personalizado de Fase 1A.4.                      |
| NSIS 1.2.0 — Notas mejoradas            | Aprobado       | Generó `Diamnote_1.2.0_x64-setup.exe` para Windows x64.                       |
| Empaquetado MSI 1.2.0                   | Pendiente      | WiX compiló el proyecto pero `light.exe` no logró enlazar el paquete final.   |
| Instalación y acceso directo            | Aprobado       | Apunta a `%LOCALAPPDATA%\Diamnote\diamnote.exe`, sin depender de CMD.         |
| Inicio desde la aplicación instalada    | Aprobado       | Proceso verificado desde la ruta instalada.                                   |
| Subsistema del ejecutable instalado     | Aprobado       | `Windows GUI`, sin hijos `cmd.exe`/`conhost.exe` al iniciarse.                |
| Abrir nota en WebView2 instalada        | Aprobado       | Editor, 4 estilos, tabla, justificado y advertencia presentes; 0 excepciones. |

## Cobertura actual

- Validación de nombres/rutas desde la capa de aplicación.
- Sanitización de script y enlaces peligrosos en Markdown.
- Conversión Markdown ↔ Tiptap para negrita persistente, tareas, avisos y alineación.
- Ciclo de montaje/desmontaje de React `StrictMode` sin consultar comandos de un editor Tiptap destruido.
- Título y alineación limitados al párrafo del cursor mientras los bloques vecinos permanecen intactos.
- Conversión de varios párrafos seleccionados en tareas independientes.
- Inserción y serialización de tablas GitHub-Flavored Markdown.
- Subrayado, tachado y enlaces serializados como Markdown recuperable.
- Colores de texto/destacado y temas de tablas/separadores conservados al serializar y volver a abrir.
- Plegado de encabezados sin cambios en el Markdown y navegación del índice derivada de H1–H3.
- Hoja medida con altura de 989 px dentro de un área visible de 542 px: el papel crece y el contenedor desplaza todo el documento.
- Metadatos de tamaño/alineación de imagen con validación de dimensiones.
- Renderizado sanitizado de destacados, alineación y bloques visuales.
- Tests Rust escritos para migración repetible, slug seguro, conservación de campos desconocidos y rollback atómico.
- Detección de formato de imagen por firma y rechazo de rutas de assets no válidas.

## Pruebas adicionales recomendadas

- Automatización de integración: crear/actualizar/reiniciar y comparar Markdown/SQLite sin intervención manual.
- Carrera de guardados y conflicto `expectedUpdatedAt`.
- Movimiento/renombrado de árboles profundos y rechazo de ciclos.
- Fallos simulados entre reemplazo de archivo y commit SQLite.
- Papelera/restauración/eliminación con archivos ausentes.
- Automatización nativa del selector de archivos y del arrastre de cada tirador de imagen sobre una nota real.
- 1.000 y 10.000 notas, archivos grandes y búsqueda.
- Compilación y prueba manual real en Android.

## Plataformas

- **Windows:** frontend y aplicación nativa compilados y ejecutados; MSI y NSIS generados.
- **Android:** arquitectura Tauri compatible; no inicializado, compilado, ejecutado ni probado.
- **Linux/macOS/iOS:** preparados a nivel de tecnologías; no verificados.
