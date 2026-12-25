# Seguridad

## Controles implementados

- Rutas recibidas por UI son IDs; Rust resuelve raíces controladas.
- `safe_join` rechaza rutas absolutas, `..`, prefijos y componentes raíz.
- Slugs eliminan separadores y los UUID evitan colisiones.
- SQLite usa parámetros, restricciones, claves foráneas e índices.
- Markdown no habilita HTML crudo y se sanitiza.
- Solo enlaces HTTP(S)/mailto se vuelven clicables en la vista previa.
- Los adjuntos se aceptan solo bajo `/assets/<uuid>/<archivo>` y Rust vuelve a validar cada componente.
- Cada adjunto tiene un límite de 100 MB. Se acepta cualquier tipo, pero solo documentos, imágenes, audio y video conocidos se abren con su programa; ejecutables, scripts, accesos directos y documentos con macros solo se muestran en su carpeta.
- La lectura de Word y PowerPoint tiene un tope de tamaño descomprimido.
- Las copias rechazan rutas que intentan salir de la carpeta de destino, y antes de restaurar se guarda el estado actual.
- La importación no sale de la carpeta elegida ni la modifica.
- El editor visual solo crea nodos registrados en su esquema; scripts y elementos HTML arbitrarios no forman parte del documento editable.
- Tamaño y alineación de imágenes se validan antes de aplicarse; no se convierten en CSS libre proporcionado por la nota.
- Los colores en directivas se limitan a HEX de seis dígitos y los temas de tabla/separador a cinco nombres permitidos; la vista previa no acepta CSS arbitrario desde Markdown.
- Contraer una sección solo cambia decoraciones visuales del editor: no borra nodos ni reescribe silenciosamente el contenido.
- Eliminación definitiva exige papelera previa y confirmación visual.
- La capacidad Tauri no concede shell ni sistema de archivos genérico, y una política CSP limita lo que la ventana puede cargar.
- La clave de la IA queda en el Administrador de credenciales de Windows; no hay comando para leerla desde la interfaz.
- Las notas se envían a la IA como material de consulta, no como instrucciones. Ver [AI.md](AI.md).
- Errores y logs no incluyen contenido completo, credenciales ni tokens.
- `.gitignore` excluye bases de datos, `.env` y artefactos.

## Riesgos conocidos

- No hay cifrado de bóveda en reposo; depende de la seguridad del usuario/sistema.
- Las copias de seguridad tampoco están cifradas. No incluyen la clave de la IA.
- Al usar la IA, el texto relacionado con la pregunta sale del equipo hacia Anthropic.
- Una imagen con dirección `https://` dentro de una nota se carga desde ese sitio, que puede ver la dirección IP.
- El instalador no está firmado.

## Registro seguro

Diamnote no escribe registros. Si se agregan, nunca registrar cuerpo de notas, front matter completo, rutas privadas innecesarias, ni la clave de la IA.
