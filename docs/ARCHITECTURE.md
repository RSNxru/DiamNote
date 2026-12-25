# Arquitectura

## Principios

- Local-first y offline-first: ninguna operación básica depende de red.
- Markdown recuperable como copia principal del conocimiento.
- SQLite como índice transaccional, no como formato propietario único.
- Dependencias dirigidas hacia el dominio.
- Errores de infraestructura traducidos antes de llegar al usuario.
- La IA es opcional: sin clave ni internet, todo lo demás funciona.

## Capas

```text
Presentación (React, Tiptap/ProseMirror, componentes)
                  ↓
Aplicación (stores y validaciones de entrada)
                  ↓
Dominio (entidades, errores, interfaces)
                  ↓
Infraestructura TypeScript (adaptadores Tauri)
                  ↓ IPC validado
Infraestructura Rust (comandos y coordinación)
             ↙                 ↘
        Markdown              SQLite
```

La presentación importa contratos y acciones, nunca `rusqlite`. Los comandos nativos reciben DTO serializables y devuelven entidades camelCase validadas por Zod. `AttachmentRepository` es la única frontera usada por React para los archivos adjuntos; el adaptador Tauri traduce sus operaciones a comandos Rust controlados.

## Estado

`notes-store.ts` conserva notas, carpetas, cursos, archivos, enlaces y filtros. `ui-store.ts` recuerda la sección abierta y los avisos, `ai-store.ts` la conversación y `settings-store.ts` los ajustes. El borrador del editor permanece local al editor para evitar que cada pulsación vuelva a renderizar toda la aplicación.

## Edición y vista previa

Tiptap mantiene un árbol ProseMirror únicamente mientras la nota está abierta. Al cargar, el adaptador Markdown convierte el cuerpo recuperable a nodos visuales; en cada cambio vuelve a serializarlo a Markdown antes de entregarlo al autoguardado. Negrita, tareas y títulos usan sintaxis común. Los avisos y la alineación usan extensiones con parser/serializador explícito para conservar las directivas existentes.

La barra consulta el estado real del editor: una marca activa permanece aplicada a lo que se escribe hasta que el usuario la desactiva. Los signos Markdown no se renderizan en la superficie de edición. La vista previa independiente continúa usando `react-markdown` y sanitización, por lo que sigue existiendo una segunda comprobación del documento persistido.

Las imágenes usan referencias `/assets/<id-de-nota>/<archivo>` en Markdown. Tamaño y alineación se guardan en el título estándar de la imagen como metadatos `diamnote:` legibles. El nodo visual y la vista previa los muestran mediante el protocolo propio `vault`, que valida la referencia y lee por partes; React nunca construye la ruta absoluta de la bóveda.

Los colores de texto/destacado y los temas de tabla/separador tienen parser y serializador explícitos. Los colores en línea aceptan HEX de seis dígitos; tablas y líneas usan una paleta nominal cerrada. El índice se deriva del árbol abierto y el plegado usa decoraciones de ProseMirror: los nodos ocultos permanecen en el documento y el Markdown no cambia.

## Persistencia

Los comandos abren una conexión breve, activan claves foráneas, WAL y `synchronous=FULL`, y aplican migraciones idempotentes. Las operaciones que afectan archivo + índice implementan compensación: si el segundo paso falla, restauran el archivo anterior. Los adjuntos se escriben con el mismo mecanismo temporal y atómico y se indexan en SQLite junto con su texto, para poder buscarlos.

## Tauri y mínimo privilegio

La ventana solo recibe `core:default` y el permiso de cerrarse después de guardar; no se exponen plugins genéricos de shell o sistema de archivos. Las únicas operaciones nativas son los comandos registrados en `lib.rs`. React nunca recibe la ruta del sistema salvo la información de diagnóstico de inicialización, que no se muestra normalmente.

## Conocimiento conectado

Al guardar una nota, Rust extrae sus `[[enlaces]]` y `#etiquetas` y actualiza las tablas derivadas en la misma transacción. Los enlaces se resuelven por título. Al cambiar un título, se reescriben los enlaces de las demás notas.

“Mi cerebro” se calcula en `application/knowledge.ts` a partir de notas, carpetas, cursos, etiquetas y enlaces. `brain-layout.ts` los ubica dentro del cerebro 3D, `graph-layout.ts` en el modo plano, y `brain-scene.ts` dibuja ambos con Three.js. `GraphCanvas` es el respaldo sin 3D. El mapa nunca guarda contenido, solo posiciones.

## Módulos nativos

| Módulo           | Responsabilidad                                        |
| ---------------- | ------------------------------------------------------ |
| `notes.rs`       | Notas, etiquetas, enlaces, papelera y búsqueda         |
| `folders.rs`     | Árbol de carpetas                                      |
| `courses.rs`     | Cursos como archivos Markdown                          |
| `attachments.rs` | Archivos, texto buscable y protocolo `vault`           |
| `vault.rs`       | Sincronización con los archivos e importación          |
| `backup.rs`      | Copias y restauración                                  |
| `ai.rs`          | Clave, selección de contexto y conversación con Claude |
| `commands.rs`    | Frontera con la interfaz                               |

## Sin conexión

Solo `ai.rs` usa internet, y solo al probar la clave o preguntar. Las imágenes con dirección `https://` dentro de una nota también se cargan desde su sitio.
