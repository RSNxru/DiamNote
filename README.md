<img src=".github/banner.png" alt="Diamnote: notas Markdown que viven en tu computador" width="100%">

# Diamnote

![Tauri](https://img.shields.io/badge/Tauri-B8860B?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-8B4513?style=flat-square&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)

Diamnote es un cerebro digital personal para Windows: notas, cursos y archivos en un solo lugar, unidos entre sí. Todo vive en tu computador como archivos Markdown que puedes abrir con cualquier programa. Puedes hacerle preguntas a Claude sobre tus propios apuntes, con tu propia clave.

![Una nota con enlaces, consejo, código y sus conexiones](docs/capturas/nota.png)

## Qué puedes hacer

### Conectar ideas

- Escribe `[[` para enlazar una nota con otra. Si no existe, se crea al hacer clic.
- Cada nota muestra quién la enlaza y a quién enlaza. Si cambias un título, los enlaces se corrigen solos.
- **Mi cerebro** muestra notas, cursos, carpetas y etiquetas dentro de un cerebro en 3D que puedes girar, acercar y filtrar. Cada cosa tiene su ícono y las conexiones se encienden con pequeños rayos.
- ¿Prefieres verlo sin el cerebro? El botón **Plano** muestra la misma red extendida, y ahí puedes ordenar los elementos a mano.
- Etiquetas con `#palabra` dentro del texto o desde el panel de la nota.

![Notas, carpetas, cursos y etiquetas dentro de un cerebro en 3D](docs/capturas/mi-cerebro.png)

![La misma red en modo plano](docs/capturas/mapa-plano.png)

### Ordenar cursos

- Módulos y lecciones con progreso, fechas, plataforma, enlace y estado.
- Pega un temario y Diamnote crea los módulos y las lecciones.
- Cada lección puede tener su propia nota y el curso guarda sus archivos.

![Un curso con sus módulos y su avance](docs/capturas/curso.png)

### Guardar archivos

- Cualquier tipo de archivo, hasta 100 MB cada uno: elegido, arrastrado o pegado.
- PDF, imágenes, audio, video y texto se ven dentro de Diamnote; los demás se abren con su programa o se muestran en su carpeta.
- El buscador (`Ctrl+K`) también encuentra texto dentro de PDF, Word, PowerPoint y archivos de texto.

### Preguntarle a la IA

- Claude responde usando las notas y archivos relacionados, y cita de dónde sacó cada parte.
- Puedes preguntar por una nota, por un curso o por todo, y guardar la respuesta como nota nueva.
- Necesita **tu clave de la API de Claude**, que se paga aparte. Sin clave, el resto de Diamnote funciona igual y sin internet.

![Una respuesta con citas a las notas](docs/capturas/ia.png)

_La respuesta de esta captura viene de un servidor de prueba, no de Claude._

### Escribir

- Editor visual: títulos, listas, tareas, tablas, colores, avisos, código e imágenes ajustables. Menú rápido con `/`.
- Vista previa, modo dividido, índice y secciones plegables.
- Nota de hoy y plantillas.
- Guardado automático, también al cerrar la ventana.

### Cuidar tus datos

- Una copia de seguridad diaria (conserva las últimas 10 automáticas) y copias manuales. Puedes guardarlas en una carpeta de Google Drive, OneDrive o un disco externo.
- Importa una carpeta de Obsidian o de Markdown sin modificar la original.
- Si editas los `.md` con otro programa, Diamnote lee los cambios al abrir o al sincronizar.
- Papelera recuperable y tema claro, oscuro o del sistema.

## Atajos

| Atajo      | Acción                        |
| ---------- | ----------------------------- |
| `Ctrl + K` | Buscar o ir a cualquier parte |
| `Ctrl + N` | Nota nueva                    |
| `Ctrl + J` | Preguntar a la IA             |
| `Ctrl + S` | Guardar ahora                 |
| `[[`       | Enlazar una nota              |
| `/`        | Insertar un bloque            |

## Estado

Versión **2.0.0**, probada en Windows 10 x64. [TESTING.md](docs/TESTING.md) separa lo comprobado de lo pendiente.

- La IA se probó de punta a punta contra un servidor de prueba local. **Falta probarla con una clave real.**
- No hay versión para Android, macOS ni Linux.
- No sincroniza entre equipos: la copia en Google Drive es un respaldo, no una sincronización.
- La bóveda no está cifrada; depende de la protección de tu cuenta de Windows.
- El instalador no está firmado, así que Windows puede mostrar un aviso al abrirlo.
- No graba voz ni lee texto dentro de imágenes o PDF escaneados.

## Tecnologías

- Tauri 2 y Rust; SQLite con búsqueda de texto completo (FTS5).
- React 19, TypeScript 6 estricto, Vite 8, Tailwind CSS 4, Zustand y Zod.
- Tiptap 3/ProseMirror para el editor, Three.js y d3-force para el mapa y PDF.js para leer PDF.
- SDK de Anthropic para Rust.
- Vitest, React Testing Library y las pruebas de Cargo.

## Requisitos para Windows

1. Node.js 22 o superior y pnpm.
2. Rust mediante [rustup](https://rustup.rs/), con toolchain estable MSVC.
3. Visual Studio Build Tools 2022 con “Desktop development with C++” y Windows 10/11 SDK.
4. WebView2 Runtime (Windows 10/11 suele incluirlo).

## Instalación

```powershell
pnpm install
```

No hay variables secretas. La clave de la IA se escribe dentro de la aplicación y queda en el Administrador de credenciales de Windows.

## Desarrollo

La forma correcta de abrir Diamnote con almacenamiento local es:

```powershell
pnpm tauri dev
```

Este comando es el modo de desarrollo: la terminal ejecuta Vite y el compilador de Tauri, por lo que debe permanecer abierta. Si cierras esa terminal, también se detiene la sesión de desarrollo.

Para el uso cotidiano, instala el paquete de Windows y abre **Diamnote** desde su acceso directo. La aplicación instalada no necesita mostrar ni mantener una ventana de CMD.

`pnpm dev` abre únicamente el frontend en navegador. Sirve para revisar la presentación, pero muestra un aviso porque el navegador no expone los comandos nativos de archivos y SQLite.

## Verificaciones

```powershell
pnpm typecheck
pnpm lint
pnpm test:run
pnpm build
pnpm format:check
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets --all-features -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

Consulta resultados reales, bloqueos y alcance en [TESTING.md](docs/TESTING.md).

## Compilar la aplicación de escritorio

```powershell
pnpm tauri build
```

El resultado queda en `src-tauri/target/release/bundle`:

- `nsis/Diamnote_2.0.0_x64-setup.exe`: el instalador recomendado, unos 7 MB.
- `msi/Diamnote_2.0.0_x64_en-US.msi`: el mismo programa en formato MSI, unos 10 MB.

## Estructura

```text
src/
├── app/                 composición y atajos
├── application/         enlaces, mapa, temarios, plantillas y validación
├── components/          editor, cursos, archivos, mapa, IA, navegación
├── domain/              entidades, errores y contratos
├── infrastructure/      comunicación con Tauri
├── stores/              estado de notas, IA, ajustes e interfaz
└── styles/              diseño claro, oscuro y adaptable

src-tauri/
├── capabilities/        permisos mínimos de la ventana
├── migrations/          esquema de SQLite
└── src/                 notas, carpetas, cursos, archivos, IA, copias y bóveda
```

## Dónde se guardan los datos

En Windows, dentro de `%APPDATA%\com.diamnote.app`:

```text
vault/
├── notes/               notas .md activas, en sus carpetas
├── trash/               notas en la papelera
├── assets/              archivos adjuntos
├── courses/             un archivo por curso
└── .diamnote/           índice SQLite
backups/                 copias de seguridad
```

Más detalles en [STORAGE.md](docs/STORAGE.md).

## Documentación

Empieza por [LEARNING_GUIDE.md](docs/LEARNING_GUIDE.md), que explica el proyecto paso a paso. Después:

- [ARCHITECTURE.md](docs/ARCHITECTURE.md): capas y recorrido de los datos.
- [DATA_MODEL.md](docs/DATA_MODEL.md): tablas y archivos.
- [STORAGE.md](docs/STORAGE.md): guardado seguro, copias e importación.
- [SECURITY.md](docs/SECURITY.md): protecciones y límites.
- [KNOWLEDGE_GRAPH.md](docs/KNOWLEDGE_GRAPH.md): cómo se arma “Mi cerebro”.
- [AI.md](docs/AI.md): qué se envía a la IA y qué no.
- [DECISIONS.md](docs/DECISIONS.md): por qué se eligió cada cosa.
- [PROJECT_PLAN.md](docs/PROJECT_PLAN.md): lo hecho y lo que podría venir.

## Solución de problemas

**“El almacenamiento local necesita la aplicación de escritorio”**: abriste `pnpm dev`; usa `pnpm tauri dev`.

**`rustc` o `cargo` no se reconoce**: instala rustup, cierra y abre la terminal y ejecuta `rustup show`.

**Tauri no detecta MSVC/SDK**: modifica Visual Studio Build Tools y añade C++ Desktop + Windows SDK.

**PowerShell bloquea `pnpm.ps1`**: usa `pnpm.cmd` o configura una política de ejecución adecuada a tu equipo.

**La IA dice que la clave no sirve**: revisa que la copiaste completa y que tu cuenta de la API tiene saldo.

**No aparece un cambio hecho con otro programa**: usa Configuración → Mis datos → Sincronizar.

---

Hecho por [Jesús Ríos Valdivia](https://github.com/RSNxru). Más proyectos en [nxru.me](https://www.nxru.me).
