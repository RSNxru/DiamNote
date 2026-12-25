<img src=".github/banner.png" alt="Diamnote: notas Markdown que viven en tu computador" width="100%">

# Diamnote

![Tauri](https://img.shields.io/badge/Tauri-B8860B?style=flat-square&logo=tauri&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-8B4513?style=flat-square&logo=rust&logoColor=white)
![React](https://img.shields.io/badge/React-149ECA?style=flat-square&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white)

Diamnote transforma tus notas en la base de un cerebro digital personal. En la fase actual permite organizar conocimiento como archivos Markdown locales, con SQLite como índice rápido, una interfaz responsive y una arquitectura preparada para crecer sin entregar el control de los datos a un servidor.

> **Estado honesto (23 de julio de 2026):** Fase 0 y Fase 1A están implementadas y verificadas en Windows. El frontend superó typecheck, lint, pruebas, build y revisión visual responsive; Rust superó formato, Clippy y pruebas. La aplicación nativa se ejecutó, guardó una nota real y produjo instaladores MSI y NSIS. Consulta [TESTING.md](docs/TESTING.md).

## Qué incluye

- Notas Markdown con título editable, CodeMirror 6, vista previa segura y modo dividido.
- Autoguardado con debounce, serialización de escrituras, estado visible y `Ctrl+S`/`Cmd+S`.
- Carpetas y subcarpetas, renombrado, árbol plegable y movimiento de notas.
- Todas las notas, recientes, favoritos, búsqueda por título/contenido y papelera recuperable.
- Temas claro, oscuro y del sistema; tamaño de texto y panel de información configurable.
- Diseño de escritorio y flujo móvil a pantalla completa.
- Persistencia local mediante archivos Markdown recuperables + índice SQLite.
- Contratos de dominio para el futuro grafo “Mi cerebro”, sin implementar una pantalla falsa.

## Capturas

La interfaz fue revisada visualmente a tamaño de escritorio y a 390×844. Las capturas versionadas se añadirán después de ejecutar la aplicación nativa con datos reales, para no documentar una demostración ficticia.

## Tecnologías

- Tauri 2 y Rust 2021.
- React 19, TypeScript 6 estricto y Vite 8.
- Tailwind CSS 4 y Lucide Icons.
- Zustand y Zod.
- CodeMirror 6.
- React Markdown, remark-gfm y rehype-sanitize.
- SQLite mediante `rusqlite` con SQLite incorporado.
- Vitest y React Testing Library.

Las versiones JavaScript exactas están bloqueadas en `pnpm-lock.yaml` y las dependencias Rust en `src-tauri/Cargo.lock`.

## Requisitos para Windows

1. Node.js 22 o superior y pnpm.
2. Rust mediante [rustup](https://rustup.rs/), con toolchain estable MSVC.
3. Visual Studio Build Tools 2022 con “Desktop development with C++” y Windows 10/11 SDK.
4. WebView2 Runtime (Windows 10/11 suele incluirlo).

## Instalación

```powershell
pnpm install
```

No hay variables secretas ni servicios externos en Fase 1A. `.env.example` documenta este límite.

## Desarrollo

La forma correcta de abrir Diamnote con almacenamiento local es:

```powershell
pnpm tauri dev
```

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

Con Rust y Build Tools instalados:

```powershell
pnpm tauri build
```

Tauri genera el ejecutable y los paquetes dentro de `src-tauri/target/release/bundle`. En la verificación del 23 de julio de 2026 se generaron:

- `src-tauri/target/release/diamnote.exe`
- `src-tauri/target/release/bundle/msi/Diamnote_0.1.0_x64_en-US.msi`
- `src-tauri/target/release/bundle/nsis/Diamnote_0.1.0_x64-setup.exe`

## Estructura

```text
src/
├── app/                 composición de la aplicación
├── application/         validación y casos de uso pequeños
├── components/          presentación por responsabilidad
├── domain/              entidades, errores y contratos de repositorio
├── infrastructure/      adaptadores de comandos Tauri
├── stores/              estado separado de notas y configuración
└── styles/              sistema visual responsive

src-tauri/
├── capabilities/        mínimo privilegio de la ventana
├── migrations/          esquema SQLite versionado
└── src/                 comandos, archivos, base de datos y errores

docs/                    decisiones y explicación del sistema
```

## Dónde se guardan los datos

Tauri usa el directorio de datos de aplicación del sistema para `com.diamnote.app` y crea:

```text
vault/
├── notes/               archivos .md activos
├── trash/               notas en papelera
└── .diamnote/
    └── diamnote.db       índice y configuración SQLite
```

La ruta exacta depende de la plataforma. En Windows se verificó en `%APPDATA%\com.diamnote.app\vault`. La arquitectura no expone rutas absolutas a React. Más detalles en [STORAGE.md](docs/STORAGE.md).

## Documentación para entender el proyecto

Empieza por [LEARNING_GUIDE.md](docs/LEARNING_GUIDE.md). Después puedes profundizar en:

- [ARCHITECTURE.md](docs/ARCHITECTURE.md): capas y flujo completo.
- [DATA_MODEL.md](docs/DATA_MODEL.md): tablas, entidades e invariantes.
- [STORAGE.md](docs/STORAGE.md): cómo se evita perder la versión anterior.
- [SECURITY.md](docs/SECURITY.md): límites y controles.
- [PROJECT_PLAN.md](docs/PROJECT_PLAN.md): fases futuras.
- [KNOWLEDGE_GRAPH.md](docs/KNOWLEDGE_GRAPH.md): diseño de Fase 1B, aún no implementada.

## Limitaciones actuales

- No hay grafo visual, Google Drive, adjuntos, cursos, IA, enlaces internos ni backlinks.
- No existe importación/reconstrucción automática desde Markdown externo todavía.
- La búsqueda usa `LIKE` parametrizado; FTS se evaluará con mediciones.
- Android está preparado conceptualmente por Tauri 2, pero no inicializado, compilado ni ejecutado.
- macOS/iOS requieren un equipo Apple y no fueron verificados.
- El instalador y el flujo principal se verificaron en Windows 10; las demás plataformas aún requieren pruebas propias.

## Solución de problemas

**“El almacenamiento local necesita la aplicación de escritorio”**: abriste `pnpm dev`; usa `pnpm tauri dev`.

**`rustc` o `cargo` no se reconoce**: instala rustup, cierra y abre la terminal y ejecuta `rustup show`.

**Tauri no detecta MSVC/SDK**: modifica Visual Studio Build Tools y añade C++ Desktop + Windows SDK.

**PowerShell bloquea `pnpm.ps1`**: usa `pnpm.cmd` o configura una política de ejecución adecuada a tu equipo.

## Roadmap

La próxima fase autorizable es **Fase 1B — Mi cerebro**. No se ha iniciado. Las fases posteriores cubren Drive, cursos/adjuntos, conocimiento conectado, distribución e IA.

---

Hecho por [Jesús Ríos Valdivia](https://github.com/RSNxru). Más proyectos en [nxru.me](https://www.nxru.me).
