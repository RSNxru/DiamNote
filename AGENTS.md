# Instrucciones para agentes de Diamnote

## Forma de trabajo

- El estado actual se encuentra en `docs/CURRENT_PHASE.md`.
- Inspecciona el repositorio y el estado de Git antes de borrar o reemplazar archivos.
- No hagas push, merge ni publiques versiones sin autorización explícita del usuario.
- Ejecuta las pruebas, el lint, el typecheck y las compilaciones aplicables.
- No declares una verificación aprobada si no se ejecutó realmente.
- Actualiza la documentación y el changelog después de cada entrega.

## Límites de arquitectura y seguridad

- Mantén las capas de presentación, aplicación, dominio e infraestructura desacopladas.
- React no ejecuta SQL ni conoce rutas nativas; se comunica mediante repositorios.
- Los archivos Markdown son la fuente recuperable del contenido y SQLite es el índice.
- No conviertas el contenido a un formato propietario ni borres campos del usuario en silencio.
- No guardes secretos, tokens, credenciales ni contenido completo de notas en logs.
- La clave de la IA vive en el Administrador de credenciales; nunca llega a la interfaz, a la bóveda ni a las copias.
- La IA solo recibe contenido cuando el usuario pregunta y nunca modifica notas por su cuenta.
- Para probar usa `DIAMNOTE_DATA_DIR` con una carpeta temporal; nunca la bóveda real.
- El grafo no debe controlar la persistencia de notas.
- Valida rutas, aplica mínimo privilegio y confirma eliminaciones definitivas.

## Convenciones

- Interfaz y documentación para el usuario en español; nombres técnicos internos en inglés.
- TypeScript estricto, componentes pequeños y errores traducidos a mensajes comprensibles.
- Fechas persistidas en UTC ISO 8601 e identificadores UUID estables.
