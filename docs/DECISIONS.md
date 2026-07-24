# Registro de decisiones de arquitectura

## DEC-001: Tauri 2

Se usa Tauri 2 para compartir la interfaz web entre escritorio y futuras plataformas móviles sin convertir el almacenamiento local en un servicio remoto.

## DEC-002: React y TypeScript estricto

React compone la presentación; TypeScript estricto protege los contratos entre UI, aplicación y comandos nativos.

## DEC-003: Markdown recuperable

El cuerpo y metadatos esenciales de cada nota viven en un archivo `.md` con front matter. El usuario puede recuperar conocimiento sin Diamnote ni SQLite.

## DEC-004: SQLite como índice

SQLite almacena metadatos, una copia buscable del contenido, configuración y relaciones futuras. No es la única copia del conocimiento.

## DEC-005: Local-first

Las escrituras se completan localmente antes de cualquier sincronización futura. La aplicación debe funcionar sin red.

## DEC-006: Drive mediante adaptador

La futura integración de Drive implementará una interfaz de almacenamiento en la nube; la UI y el dominio no dependerán de Google.

## DEC-007: Grafo desacoplado

El grafo de Fase 1B se derivará del dominio mediante un servicio y un adaptador visual. Las posiciones no serán la fuente del conocimiento.

## DEC-008: IA fuera del cliente inicialmente

La IA queda fuera del MVP y deberá operar detrás de una interfaz, con fuentes y confirmación antes de modificar datos.

## DEC-009: Persistencia nativa en Rust

Los comandos Tauri coordinan validación, archivos Markdown y SQLite. La UI consume repositorios TypeScript y nunca ejecuta SQL ni construye rutas absolutas.

## DEC-010: Búsqueda LIKE durante el MVP

La Fase 1A usa consultas parametrizadas por título y contenido. FTS queda como mejora medida para evitar diferencias de compilación entre plataformas.

## DEC-011: Identidad visual ámbar

La identidad principal utiliza ámbar, amarillo cálido y naranja oscuro. El ámbar evoca conocimiento, energía y luz, mientras los tonos oscuros mantienen contraste accesible en botones y foco. Se evita el violeta como color de marca.
