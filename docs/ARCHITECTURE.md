# Arquitectura

## Principios

- Local-first y offline-first: ninguna operación básica depende de red.
- Markdown recuperable como copia principal del conocimiento.
- SQLite como índice transaccional, no como formato propietario único.
- Dependencias dirigidas hacia el dominio.
- Errores de infraestructura traducidos antes de llegar al usuario.
- Grafo, nube e IA detrás de adaptadores futuros.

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

La presentación importa contratos y acciones, nunca `rusqlite`. Los comandos nativos reciben DTO serializables y devuelven entidades camelCase validadas por Zod. `AttachmentRepository` es la única frontera usada por React para guardar o leer imágenes locales; el adaptador Tauri traduce sus operaciones a comandos Rust controlados.

## Estado

`notes-store.ts` conserva colección, carpetas, filtro, búsqueda y selección. `settings-store.ts` conserva apariencia. El borrador del editor permanece local al editor para evitar que cada pulsación vuelva a renderizar toda la aplicación.

## Edición y vista previa

Tiptap mantiene un árbol ProseMirror únicamente mientras la nota está abierta. Al cargar, el adaptador Markdown convierte el cuerpo recuperable a nodos visuales; en cada cambio vuelve a serializarlo a Markdown antes de entregarlo al autoguardado. Negrita, tareas y títulos usan sintaxis común. Los avisos y la alineación usan extensiones con parser/serializador explícito para conservar las directivas existentes.

La barra consulta el estado real del editor: una marca activa permanece aplicada a lo que se escribe hasta que el usuario la desactiva. Los signos Markdown no se renderizan en la superficie de edición. La vista previa independiente continúa usando `react-markdown` y sanitización, por lo que sigue existiendo una segunda comprobación del documento persistido.

Las imágenes usan referencias `/assets/<id-de-nota>/<archivo>` en Markdown. Tamaño y alineación se guardan en el título estándar de la imagen como metadatos `diamnote:` legibles. El nodo visual y la vista previa piden los bytes mediante `AttachmentRepository`; React nunca construye ni recibe la ruta absoluta de la bóveda.

Los colores de texto/destacado y los temas de tabla/separador tienen parser y serializador explícitos. Los colores en línea aceptan HEX de seis dígitos; tablas y líneas usan una paleta nominal cerrada. El índice se deriva del árbol abierto y el plegado usa decoraciones de ProseMirror: los nodos ocultos permanecen en el documento y el Markdown no cambia.

## Persistencia

Los comandos abren una conexión breve, activan claves foráneas, WAL y `synchronous=FULL`, y aplican migraciones idempotentes. Las operaciones que afectan archivo + índice implementan compensación: si el segundo paso falla, restauran el archivo anterior. Las imágenes se escriben con el mismo mecanismo temporal y atómico, aunque no se indexan en SQLite porque su referencia ya vive en el Markdown.

## Tauri y mínimo privilegio

La ventana solo recibe `core:default`; no se exponen plugins genéricos de shell o sistema de archivos. Las únicas operaciones nativas son los comandos registrados en `lib.rs`. React nunca recibe la ruta del sistema salvo la información de diagnóstico de inicialización, que no se muestra normalmente.

## Límites futuros

- **Grafo:** `KnowledgeGraphService` derivará nodos/aristas de la jerarquía y un adaptador visual los renderizará.
- **Drive:** `CloudStorageProvider` sincronizará archivos ya confirmados localmente.
- **IA:** `KnowledgeProcessor` producirá resultados con fuentes y nunca modificará notas sin confirmación.
