# Seguridad

## Controles implementados

- Rutas recibidas por UI son IDs; Rust resuelve raíces controladas.
- `safe_join` rechaza rutas absolutas, `..`, prefijos y componentes raíz.
- Slugs eliminan separadores y los UUID evitan colisiones.
- SQLite usa parámetros, restricciones, claves foráneas e índices.
- Markdown no habilita HTML crudo y se sanitiza.
- Solo enlaces HTTP(S)/mailto se vuelven clicables en la vista previa.
- Las imágenes locales se aceptan solo bajo `/assets/<uuid-de-nota>/<archivo>` y Rust vuelve a validar cada componente.
- PNG, JPG, GIF y WebP se reconocen por su firma binaria, no solo por nombre o extensión.
- Cada imagen tiene un límite de 10 MB; SVG y otros formatos no admitidos se rechazan.
- El editor visual solo crea nodos registrados en su esquema; scripts y elementos HTML arbitrarios no forman parte del documento editable.
- Tamaño y alineación de imágenes se validan antes de aplicarse; no se convierten en CSS libre proporcionado por la nota.
- Los colores en directivas se limitan a HEX de seis dígitos y los temas de tabla/separador a cinco nombres permitidos; la vista previa no acepta CSS arbitrario desde Markdown.
- Contraer una sección solo cambia decoraciones visuales del editor: no borra nodos ni reescribe silenciosamente el contenido.
- Eliminación definitiva exige papelera previa y confirmación visual.
- La capacidad Tauri no concede shell ni sistema de archivos genérico.
- Errores y logs no incluyen contenido completo, credenciales ni tokens.
- `.gitignore` excluye bases de datos, `.env` y artefactos.

## Riesgos conocidos

- No hay cifrado de bóveda en reposo; depende de la seguridad del usuario/sistema.
- Enlaces externos deben pasar en una fase futura por un abridor nativo con confirmación; el navegador actual solo genera vínculos seguros.
- La importación general y los adjuntos distintos de imágenes aún necesitarán límites específicos, cuarentena y pruebas adicionales en Fase 3.

## Registro seguro

La dependencia `log` queda disponible para eventos estructurados. Nunca registrar cuerpo de notas, front matter completo, rutas privadas innecesarias, secretos o códigos OAuth.
