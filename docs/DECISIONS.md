# Registro de decisiones de arquitectura

## DEC-001: Tauri 2

Se usa Tauri 2 para compartir la interfaz web entre escritorio y futuras plataformas móviles sin convertir el almacenamiento local en un servicio remoto.

## DEC-002: React y TypeScript estricto

React compone la presentación; TypeScript estricto protege los contratos entre UI, aplicación y comandos nativos.

## DEC-003: Markdown recuperable

El cuerpo y metadatos esenciales de cada nota viven en un archivo `.md` con front matter. El usuario puede recuperar conocimiento sin Diamnote ni SQLite.

## DEC-004: SQLite como índice

SQLite almacena metadatos, una copia buscable del contenido, configuración y relaciones. No es la única copia del conocimiento.

## DEC-005: Local-first

Las escrituras se completan localmente antes de cualquier sincronización futura. La aplicación debe funcionar sin red.

## DEC-006: Drive mediante adaptador

Una futura integración de Drive implementará una interfaz de almacenamiento en la nube; la UI y el dominio no dependerán de Google. En la versión 2 basta con guardar las copias en una carpeta de Drive.

## DEC-007: Grafo desacoplado

El grafo se deriva del dominio y se dibuja aparte. Las posiciones no son la fuente del conocimiento.

## DEC-008: IA fuera del cliente inicialmente (reemplazada por DEC-013)

La IA queda fuera del MVP y deberá operar detrás de una interfaz, con fuentes y confirmación antes de modificar datos.

## DEC-009: Persistencia nativa en Rust

Los comandos Tauri coordinan validación, archivos Markdown y SQLite. La UI consume repositorios TypeScript y nunca ejecuta SQL ni construye rutas absolutas.

## DEC-010: Búsqueda LIKE durante el MVP (reemplazada por DEC-014)

La Fase 1A usa consultas parametrizadas por título y contenido. FTS queda como mejora medida para evitar diferencias de compilación entre plataformas.

## DEC-011: Identidad visual ámbar

La identidad principal utiliza ámbar, amarillo cálido y naranja oscuro. El ámbar evoca conocimiento, energía y luz, mientras los tonos oscuros mantienen contraste accesible en botones y foco. Se evita el violeta como color de marca.

## DEC-012: Enlaces por título

Se usa `[[Título]]`, igual que Obsidian: es legible, se importa sin conversión y permite enlazar algo que aún no existe. A cambio, cambiar un título obliga a reescribir los enlaces de otras notas; Diamnote lo hace solo si el título es único.

## DEC-013: IA con la clave del usuario, desde Rust

Diamnote habla directamente con la API de Claude, sin servidor propio. La clave queda en el Administrador de credenciales de Windows y la interfaz nunca la recibe de vuelta. No se usan embeddings: FTS5 elige las notas relacionadas, sin otro servicio ni costo.

## DEC-014: FTS5

SQLite viene incluido con la aplicación, así que FTS5 está siempre disponible. Reemplaza `LIKE`, ignora tildes y ordena por relevancia.

## DEC-015: Cursos como Markdown

Un curso es un archivo legible, igual que una nota. Si se pierde el índice, no se pierde el curso.

## DEC-016: Mapa con d3-force y canvas

`d3-force` solo calcula posiciones; el dibujo es propio, en canvas. Evita una biblioteca visual grande.

## DEC-017: Los archivos mandan

Al sincronizar, el contenido del `.md` reemplaza al del índice. Si falta un archivo, se vuelve a escribir desde el índice para no perder la nota.

## DEC-018: Cerebro en 3D con Three.js

Reemplaza en parte a DEC-016. Three.js evita escribir WebGL a mano y permite usar la misma escena para el cerebro y el modo plano. Es una biblioteca grande, por eso se descarga solo al abrir “Mi cerebro”. El mapa en canvas de DEC-016 queda como respaldo para equipos sin 3D.
