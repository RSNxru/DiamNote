# Pruebas y verificación

Última ejecución: 25 de diciembre de 2026, Windows 10.0.19045 x64, versión 2.0.0.

## Verificaciones automáticas

| Comando                                    | Resultado                                     |
| ------------------------------------------ | --------------------------------------------- |
| `pnpm typecheck`                           | Aprobado                                      |
| `pnpm lint`                                | Aprobado, sin advertencias                    |
| `pnpm test:run`                            | Aprobado: 61 pruebas en 10 archivos           |
| `pnpm build`                               | Aprobado (se ejecuta dentro de `tauri build`) |
| `pnpm format:check`                        | Aprobado                                      |
| `cargo fmt --check`                        | Aprobado                                      |
| `cargo clippy --all-targets … -D warnings` | Aprobado                                      |
| `cargo test`                               | Aprobado: 49 pruebas                          |
| `pnpm tauri build`                         | Aprobado: generó el MSI y el NSIS             |

## Probado en la aplicación nativa

Con datos de demostración en una carpeta aparte, moviendo el mouse y el teclado de la ventana real:

- Abrir una nota no la modifica; crear, guardar, favoritos, etiquetas y nota de hoy.
- Cerrar la ventana guarda lo último que se escribió.
- Carpetas: crear, renombrar, eliminar, filtrar, y mover o arrastrar notas.
- Papelera: enviar, restaurar y vaciar.
- Enlaces, cursos, plantillas, menú `/`, modo dividido y búsqueda con `Ctrl+K`.
- Archivos: subir y eliminar.
- Copia de seguridad y restauración; sincronizar un `.md` editado fuera.
- Importar una carpeta de Obsidian con el selector de Windows.
- Tema oscuro y ventanas medianas y angostas.
- Mi cerebro en 3D y plano: elegir, abrir, buscar, filtrar, acercar, arrastrar, cambiar de forma varias veces y pasar al mapa simple si falla el 3D.
- Mi cerebro con 600 notas ficticias.
- Abrir con la 2.0.0 una copia de una bóveda creada con la 1.2.0: conserva todas las notas y no cambia sus archivos.

## Probado solo en parte

- **IA:** clave incorrecta, clave aceptada, respuesta con citas, detener y guardar como nota se probaron contra un servidor local que imita la API. **Nunca se ha usado una clave real ni se ha recibido una respuesta de Claude.**
- **Instaladores:** se generaron y el ejecutable compilado se abrió y se usó. **No se instalaron** en este equipo ni en uno limpio. No están firmados.

## Sin probar

- Ejecutar el instalador nuevo sobre la versión 1.2.0 instalada.
- Miles de notas, archivos cercanos a 100 MB y equipos con gráficos lentos.
- Lectores de pantalla.
- Windows 11, Android, macOS y Linux.
