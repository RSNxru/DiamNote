# Modelo de datos

## Entidades activas

### Note

UUID estable, título, ruta relativa, carpeta opcional, contenido, extracto, favorito, estado de papelera, fechas UTC y SHA-256 del contenido. Renombrar o mover no cambia el ID.

### Folder

UUID, nombre visible, padre opcional, ruta relativa y fechas. La relación autorreferente usa `ON DELETE RESTRICT` para no borrar conocimiento accidentalmente.

### AppSetting

Clave, JSON serializado y fecha: apariencia, modelo de IA, aceptación del aviso de privacidad y carpeta de copias. La clave de la IA **no** está aquí.

### Course

Vive en `courses/*.md`, no en SQLite. El front matter guarda plataforma, enlace, estado, fechas, carpeta, módulos y lecciones; el cuerpo es la descripción. Una lección puede apuntar a una nota por su ID.

### Attachment

UUID, dueño (nota o curso), nombre original, ruta relativa, tipo, tamaño y texto extraído cuando el formato lo permite.

### Link

Nota de origen y título de destino normalizado. Se deriva del contenido y puede apuntar a una nota que todavía no existe.

### Tag

`note_tags.inline` distingue las etiquetas escritas en el texto de las agregadas desde el panel.

### Búsqueda y mapa

`notes_fts` y `attachments_fts` son índices FTS5 mantenidos con triggers. `graph_positions` guarda dónde quedó cada nodo del mapa.

## Índices y restricciones

- Título normalizado, modificación, carpeta, favorito y eliminado en notas.
- Nombre de carpeta y unicidad del nombre por padre (sin distinguir mayúsculas).
- Claves foráneas activas y checks booleanos.
- Rutas relativas únicas.

## Eliminación y recuperación

Papelera es una eliminación lógica con movimiento físico. La eliminación definitiva borra la fila (y relaciones por cascade) solo después de apartar el archivo; si la transacción falla, el archivo vuelve.

## Migraciones

- `001_initial.sql`: notas, carpetas, etiquetas y ajustes.
- `002_knowledge.sql`: enlaces, etiquetas en el texto, adjuntos y búsqueda FTS5.

Cada una se registra en `schema_migrations`. Las futuras serán archivos nuevos; una migración publicada no debe editarse.
