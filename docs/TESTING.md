# Pruebas y verificación

Fecha de la última ejecución: 23 de julio de 2026, Windows 10.0.19045 x64.

| Comando / comprobación                  | Resultado real | Observaciones                                                                |
| --------------------------------------- | -------------- | ---------------------------------------------------------------------------- |
| `pnpm typecheck`                        | Aprobado       | TypeScript 6 estricto, sin errores.                                          |
| `pnpm lint`                             | Aprobado       | ESLint, 0 advertencias permitidas.                                           |
| `pnpm test:run`                         | Aprobado       | 3 archivos, 5 pruebas; incluye debounce con cambios rápidos.                 |
| `pnpm build`                            | Aprobado       | Vite produjo `dist`; editor separado en carga diferida.                      |
| `pnpm peers check`                      | Aprobado       | Sin conflictos tras fijar TypeScript compatible.                             |
| Revisión visual escritorio              | Aprobado       | Composición, bienvenida, navegación y paleta ámbar.                          |
| Revisión visual 390×844                 | Aprobado       | Cabecera, lista, FAB, barra inferior y safe areas.                           |
| Consola del navegador                   | Aprobado       | Sin errores ni advertencias.                                                 |
| `pnpm tauri info`                       | Aprobado       | Rust 1.97.1, Cargo 1.97.1, WebView2, MSVC 14.44 y Windows SDK 10.0.26100.    |
| `cargo fmt --check`                     | Aprobado       | Código Rust formateado.                                                      |
| `cargo clippy … -D warnings`            | Aprobado       | Todos los targets y features sin advertencias.                               |
| `cargo test`                            | Aprobado       | 4 pruebas: migración, slug, front matter y rollback atómico.                 |
| `pnpm tauri dev`                        | Aprobado       | La ventana nativa inició correctamente.                                      |
| Crear y guardar desde la ventana nativa | Aprobado       | “Prueba escritorio” quedó en Markdown y actualizó `diamnote.db`.             |
| Relanzar `target/release/diamnote.exe`  | Aprobado       | El proceso de producción inició correctamente usando los recursos incluidos. |
| `pnpm tauri build`                      | Aprobado       | Generó ejecutable, MSI y NSIS para Windows x64.                              |

## Cobertura actual

- Validación de nombres/rutas desde la capa de aplicación.
- Sanitización de script y enlaces peligrosos en Markdown.
- Tests Rust escritos para migración repetible, slug seguro, conservación de campos desconocidos y rollback atómico.

## Pruebas adicionales recomendadas

- Automatización de integración: crear/actualizar/reiniciar y comparar Markdown/SQLite sin intervención manual.
- Carrera de guardados y conflicto `expectedUpdatedAt`.
- Movimiento/renombrado de árboles profundos y rechazo de ciclos.
- Fallos simulados entre reemplazo de archivo y commit SQLite.
- Papelera/restauración/eliminación con archivos ausentes.
- 1.000 y 10.000 notas, archivos grandes y búsqueda.
- Compilación y prueba manual real en Android.

## Plataformas

- **Windows:** frontend y aplicación nativa compilados y ejecutados; MSI y NSIS generados.
- **Android:** arquitectura Tauri compatible; no inicializado, compilado, ejecutado ni probado.
- **Linux/macOS/iOS:** preparados a nivel de tecnologías; no verificados.
