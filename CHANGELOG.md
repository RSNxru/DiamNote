# Changelog

## 2.0.0 — Mi cerebro — 2026-12-25

### Añadido

- Enlaces `[[entre notas]]` con sugerencias, enlaces recibidos y corrección automática al cambiar un título.
- “Mi cerebro”: notas, cursos, carpetas y etiquetas dentro de un cerebro en 3D, con íconos, conexiones y rayos. Se puede girar, acercar, filtrar y recorrer.
- Modo “Plano”: la misma red sin el cerebro; permite ordenar los elementos a mano y recuerda dónde quedaron.
- Cursos con módulos, lecciones, progreso, fechas, notas y archivos. Crea la estructura desde un temario pegado.
- Archivos de cualquier tipo, hasta 100 MB, con visor para PDF, imágenes, audio, video y texto.
- Etiquetas en el texto y desde el panel de la nota.
- Buscador general (`Ctrl+K`) que incluye el texto de PDF, Word, PowerPoint y archivos de texto.
- Preguntas a Claude sobre las notas, con citas, usando una clave propia guardada en el Administrador de credenciales de Windows.
- Nota de hoy, plantillas y menú `/`.
- Copias de seguridad diarias y manuales, restauración y elección de carpeta.
- Importación de carpetas de Obsidian o Markdown.
- Sincronización con cambios hechos fuera de Diamnote y reconstrucción del índice si se daña.
- Mover, filtrar y eliminar carpetas; arrastrar notas a una carpeta.

### Cambiado

- La búsqueda usa FTS5: ignora tildes y ordena por relevancia.
- La aplicación guarda lo pendiente antes de cerrarse.
- Un fallo de la interfaz muestra una pantalla de recuperación en vez de quedar en blanco.
- Tauri 2.13 en Rust, API y CLI.

### Corregido

- Abrir una nota ya no cambia su fecha ni reescribe su archivo.

### Seguridad

- Solo los formatos de documento, imagen, audio y video conocidos se abren con su programa; lo demás solo se muestra en su carpeta.
- Límites de lectura en documentos de Office, y rechazo de copias de seguridad con rutas fuera de la bóveda.

### Pendiente

- Probar la IA con una clave real; hasta ahora se probó contra un servidor local.

## 1.2.0 — Notas mejoradas — 2026-07-24

### Cambiado

- El papel usa una superficie cálida propia y crece con todo el contenido; el área que lo rodea tiene más contraste en claro y oscuro.
- La cinta conserva su lectura tipo Word, pero cada grupo tiene una caja, un acento sutil y una separación visual más clara.
- La hoja, el índice y la cinta se adaptan a ventanas estrechas sin cambiar el formato guardado.

### Añadido

- Colores libres para texto y destacado, conservados como directivas Markdown legibles.
- Cinco temas seguros para separadores y tablas: neutro, ámbar, azul, verde y rojo.
- Índice navegable de H1–H3 con conteo de palabras/caracteres.
- Encabezados plegables: ocultan visualmente su sección sin eliminarla ni modificar su Markdown.
- Grupo Herramientas con índice y acción para expandir todas las secciones.
- Pruebas de ida/vuelta para colores, tablas, separadores y plegado; 28 pruebas frontend aprobadas.

### Límites respetados

- No se añadió un botón de IA ficticio. La IA real sigue reservada para Fase 6 y requerirá privacidad, fuentes y una función verificable.

## Desarrollo de 1.2.0 — Fase 1A.3 — 2026-07-24

### Corregido

- Títulos, subtítulos y texto normal modifican únicamente el bloque del cursor o los bloques seleccionados.
- La alineación dejó de usar un contenedor compartido: izquierda, centro, derecha y justificado se conservan por párrafo o título.
- Una selección de varios párrafos se convierte en una lista con un elemento independiente por párrafo, incluidas las tareas clicables.

### Añadido

- Texto: subrayado, tachado, enlaces seguros, limpieza de formato y tercer nivel de encabezado.
- Párrafo: bloque de código, justificado y mensajes más claros sobre el alcance de cada acción.
- Destacar: nuevo bloque visual “Advertencia”.
- Insertar: tablas Markdown 3×3, separadores y controles contextuales para filas, columnas y encabezados.
- Pruebas de regresión para formato por bloque, tareas múltiples, tablas, enlaces y ciclo de vida React.

### Límites respetados

- No se agregó transcripción automática: la IA continúa reservada para la Fase 6.
- No se agregaron notas de voz ni adjuntos generales: su diseño pertenece a la Fase 3 y requiere definir grabación, permisos, formato y portabilidad.

## Desarrollo de 1.2.0 — Fase 1A.2 — 2026-07-24

### Cambiado

- Edición Markdown reemplazada por una superficie visual Tiptap/ProseMirror que oculta los signos y conserva Markdown al guardar.
- Barra rediseñada como cinta agrupada tipo Word, con botones activos según el cursor y formatos persistentes mientras se escribe.
- Selección y contraste mejorados en temas claro y oscuro.

### Añadido

- Tareas clicables directamente durante la edición.
- Imágenes redimensionables mediante tiradores o tamaños S/M/L, con alineación izquierda, centro y derecha.
- Metadatos Markdown legibles para conservar tamaño y alineación de imágenes.
- Pruebas de ida/vuelta entre Markdown y el documento visual.

### Corregido

- El ejecutable de producción usa el subsistema gráfico de Windows y deja de abrir una ventana de CMD.
- Abrir una nota ya no deja la aplicación en blanco cuando React verifica el ciclo de vida del editor: la cinta evita consultar comandos de una instancia Tiptap ya destruida.

## Desarrollo de 1.2.0 — Fase 1A.1 — 2026-07-24

### Añadido

- Barra visual del editor para negrita, cursiva, destacado, código, títulos, subtítulos, listas, tareas, citas y alineación.
- Bloques visuales “Apunte”, “Consejo” y “Recordar” con sintaxis Markdown recuperable.
- Inserción de imágenes locales PNG, JPG, GIF y WebP desde el editor.
- Repositorio de adjuntos desacoplado y comandos nativos dedicados para guardar y leer imágenes.
- Pruebas de los transformadores Markdown, el renderizado seguro y las rutas de imágenes.

### Seguridad

- Límite de 10 MB por imagen, validación por firma binaria y rechazo de rutas fuera de `vault/assets`.
- SVG no se admite para evitar contenido ejecutable; la vista previa mantiene la sanitización existente.

### Documentación

- Explicación del flujo de formato, imágenes y diferencia entre desarrollo con terminal y aplicación instalada.

## 0.1.0 — 2026-07-23

### Añadido

- Base Tauri 2, React, TypeScript, Vite, Tailwind y pnpm.
- Dominio y repositorios desacoplados.
- Persistencia Markdown + SQLite con migración inicial y escritura compensable.
- Notas, carpetas, búsqueda, favoritos, recientes y papelera.
- CodeMirror, vista previa segura, autoguardado y atajo manual.
- Temas, ajustes, escritorio y móvil responsive.
- Contratos de Fase 1B y documentación completa de fases futuras.
- Pruebas frontend/Rust y guía pedagógica.
- Logo propio de Diamnote: elefante geométrico dentro de un diamante, en ámbar, amarillo cálido y naranja.
- Ejecutable nativo e instaladores MSI y NSIS para Windows x64.

### Cambiado

- Identidad visual migrada de violeta a ámbar, amarillo cálido y naranja.

### Verificado

- Frontend, Rust, ejecución nativa, persistencia Markdown + SQLite y build de Windows.

### Limitaciones

- Android y plataformas Apple no se compilaron ni probaron.
- No se inició Fase 1B.
