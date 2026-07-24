# Modelo de datos

## Entidades activas

### Note

UUID estable, título, ruta relativa, carpeta opcional, contenido, extracto, favorito, estado de papelera, fechas UTC y SHA-256 del contenido. Renombrar o mover no cambia el ID.

### Folder

UUID, nombre visible, padre opcional, ruta relativa y fechas. La relación autorreferente usa `ON DELETE RESTRICT` para no borrar conocimiento accidentalmente.

### AppSetting

Clave, JSON serializado y fecha. En Fase 1A guarda tema, tamaño de texto, panel informativo y vista inicial (`notes`).

## Entidades preparadas

`tags`, `note_tags` y `graph_positions` existen en la migración para metadatos básicos y Fase 1B/4. Todavía no se presentan como funciones completas.

## Índices y restricciones

- Título normalizado, modificación, carpeta, favorito y eliminado en notas.
- Nombre de carpeta y unicidad del nombre por padre (sin distinguir mayúsculas).
- Claves foráneas activas y checks booleanos.
- Rutas relativas únicas.

## Eliminación y recuperación

Papelera es una eliminación lógica con movimiento físico. La eliminación definitiva borra la fila (y relaciones por cascade) solo después de apartar el archivo; si la transacción falla, el archivo vuelve.

## Migraciones

`001_initial.sql` es idempotente y registra versión 1 en `schema_migrations`. Las futuras migraciones serán archivos nuevos; una migración publicada no debe editarse en sitio.
