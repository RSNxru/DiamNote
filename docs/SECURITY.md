# Seguridad

## Controles implementados

- Rutas recibidas por UI son IDs; Rust resuelve raíces controladas.
- `safe_join` rechaza rutas absolutas, `..`, prefijos y componentes raíz.
- Slugs eliminan separadores y los UUID evitan colisiones.
- SQLite usa parámetros, restricciones, claves foráneas e índices.
- Markdown no habilita HTML crudo y se sanitiza.
- Solo enlaces HTTP(S)/mailto se vuelven clicables en la vista previa.
- Eliminación definitiva exige papelera previa y confirmación visual.
- La capacidad Tauri no concede shell ni sistema de archivos genérico.
- Errores y logs no incluyen contenido completo, credenciales ni tokens.
- `.gitignore` excluye bases de datos, `.env` y artefactos.

## Riesgos conocidos

- No hay cifrado de bóveda en reposo; depende de la seguridad del usuario/sistema.
- No se ha completado auditoría nativa porque falta compilar con Clippy/tests.
- Enlaces externos deben pasar en una fase futura por un abridor nativo con confirmación; el navegador actual solo genera vínculos seguros.
- La importación y los adjuntos necesitarán límites de tamaño/tipo y cuarentena.

## Registro seguro

La dependencia `log` queda disponible para eventos estructurados. Nunca registrar cuerpo de notas, front matter completo, rutas privadas innecesarias, secretos o códigos OAuth.
