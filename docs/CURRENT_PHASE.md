# Estado de la fase actual

## Fase activa

Fase 1A.4 — Personalización, papel e índice del editor, entrega completada. Amplía la Fase 1A y no inicia la Fase 1B.

Versión publicada del código: **1.2.0 — Notas mejoradas**.

## Objetivos

- Construir una aplicación local-first funcional sobre Tauri 2, React y TypeScript.
- Persistir cada nota como Markdown recuperable e indexarla en SQLite.
- Ofrecer carpetas, búsqueda, favoritos, recientes, papelera, temas y editor responsive.
- Hacer que el editor Markdown sea más accesible mediante controles visuales sin convertir las notas a un formato propietario.
- Editar como en un procesador de texto: formato persistente, sin mostrar los signos Markdown y con controles visuales activos.
- Permitir tareas clicables e imágenes ajustables y alineables dentro de la edición.
- Verificar cada capa con las herramientas disponibles.

## Completado

- Inspección inicial: repositorio Git vacío, Node 24 y pnpm 11 disponibles.
- Plan y reglas de contribución iniciales.
- Implementación del frontend y arquitectura de Fase 0.
- Implementación funcional de Fase 1A en React y comandos Tauri/Rust.
- Typecheck, lint, pruebas frontend, build y revisión visual responsive.
- Instalación de Rust/Cargo, MSVC 14.44 y Windows SDK 10.0.26100.
- Rustfmt, Clippy con advertencias como error y cuatro pruebas Rust aprobadas.
- Ejecución nativa, guardado real Markdown + SQLite y relanzamiento del ejecutable de producción.
- Build de Windows con ejecutable, instalador MSI e instalador NSIS.
- Documentación técnica y guía pedagógica en español.
- Barra visual para negrita, cursiva, destacado, código, títulos, listas, citas y alineación.
- Bloques visuales “Apunte”, “Consejo” y “Recordar”, conservados como texto legible dentro del Markdown.
- Imágenes PNG, JPG, GIF y WebP dentro de notas, guardadas localmente y con un límite de 10 MB.
- Trece pruebas frontend y seis pruebas Rust aprobadas; typecheck, lint, formato, build y Clippy aprobados.
- Instalador NSIS regenerado, aplicación instalada e inicio desde el acceso directo verificado sin CMD.
- Editor Tiptap visual con Markdown bidireccional, formatos persistentes y cinta agrupada tipo Word.
- Tareas clicables, imágenes redimensionables/alineables y contraste claro/oscuro revisado.
- Ejecutable verificado como `Windows GUI`, sin proceso CMD o consola secundaria.
- Diecisiete pruebas frontend y seis pruebas Rust aprobadas después de Fase 1A.2.
- Apertura de notas corregida y verificada en la WebView2 nativa sin excepciones del ciclo de vida de Tiptap.
- Formato por bloque corregido: títulos y alineación ya no afectan contenedores compartidos ni toda la hoja.
- Cinta ampliada con subrayado, tachado, enlaces, limpieza, H3, código, justificado, advertencias, separadores y tablas editables.
- Veintitrés pruebas frontend aprobadas, incluidas tareas múltiples, tabla Markdown y selección por párrafo.
- Papel de altura natural y área exterior con contraste diferenciado en temas claro y oscuro.
- Colores persistentes para texto/destacado y temas persistentes para tablas/separadores.
- Índice H1–H3 navegable, estadísticas y encabezados plegables sin pérdida de contenido.
- Veintiocho pruebas frontend aprobadas después de Fase 1A.4.
- Instalador NSIS de Fase 1A.4 generado, instalado y aplicación de escritorio relanzada desde `%LOCALAPPDATA%`.

## Pendiente

- Ampliar la automatización end-to-end y las pruebas de volumen antes de una distribución pública.
- Inicializar y verificar Android cuando esa plataforma pase a estar en alcance.
- Reservar la biblioteca general de adjuntos, PDF y cursos para la Fase 3.
- Reservar grabación de voz para la Fase 3 y transcripción automática para la Fase 6.

## Bloqueos de entorno conocidos

- No hay bloqueos para continuar el desarrollo de escritorio en este equipo.

## Próximo paso permitido

Detenerse y solicitar autorización antes de iniciar **Fase 1B — Mi cerebro**; no iniciar esa fase automáticamente.
