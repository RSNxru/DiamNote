# Guía para entender qué se construyó

Esta guía está pensada para leer el proyecto sin tener que aceptar una “caja negra”. Explica las ideas primero y luego señala los archivos donde puedes comprobarlas.

## 1. La idea central: dos copias con responsabilidades distintas

Una nota no vive solamente en una base de datos. Diamnote guarda:

1. **El conocimiento recuperable** en un archivo Markdown legible por cualquier editor.
2. **El índice rápido** en SQLite para listar, buscar, filtrar y relacionar notas.

Si algún día el índice se pierde, los `.md` siguen conteniendo ID, título, fechas, etiquetas y cuerpo. Diamnote reconstruye el índice a partir de ellos (`src-tauri/src/vault.rs`).

## 2. Qué ocurre cuando escribes

```text
Tecla
  → borrador React (no toca disco)
  → espera de 700 ms
  → comando Tauri tipado
  → comprueba que la versión no cambió
  → genera front matter + cuerpo Markdown
  → escribe y sincroniza un archivo temporal
  → conserva el archivo anterior como respaldo
  → reemplaza el archivo visible
  → actualiza SQLite dentro de una transacción
  → confirma y borra el respaldo
```

Si SQLite falla, se ejecuta rollback del archivo. Si llega una nueva edición mientras se guarda otra, la segunda espera y se vuelve a guardar con la versión recién confirmada. Así una respuesta antigua no debe sobrescribir una nueva.

Lee este recorrido en:

- `src/components/editor/NoteEditor.tsx`: debounce, estados y cola de guardado.
- `src/infrastructure/tauri/tauri-note-repository.ts`: frontera UI/nativo.
- `src-tauri/src/notes.rs`: coordinación archivo + transacción.
- `src-tauri/src/filesystem.rs`: reemplazo temporal, respaldo y rollback.

## 3. Por qué hay capas

El objetivo no es crear carpetas por estética, sino impedir dependencias difíciles de cambiar:

```text
Componente React
      ↓ usa
Store / aplicación
      ↓ usa una interfaz
Repositorio de dominio
      ↓ implementado por
Adaptador Tauri
      ↓ invoca
Comando Rust
      ↓ coordina
Markdown + SQLite
```

React desconoce rutas absolutas y SQL. Las entidades del dominio desconocen React. Por eso agregar el mapa y la IA no obligó a reescribir el editor.

## 4. Cómo se representa una nota

En TypeScript, `Note` describe lo que consume la UI y Zod valida datos que cruzan la frontera nativa. En Rust, una estructura equivalente se serializa con nombres camelCase.

El ID UUID es la identidad; el título y la ubicación pueden cambiar sin cambiar ese ID. El nombre físico añade los primeros ocho caracteres del ID:

```text
introduccion-a-docker-a1b2c3d4.md
```

Esto mantiene rutas comprensibles y evita colisiones entre títulos iguales.

## 5. Carpetas sin ciclos

Cada carpeta tiene un `parentId`. Antes de mover una carpeta, Rust recorre los padres del destino. Si encuentra el ID de la carpeta que se está moviendo, rechaza la operación con `FOLDER_CYCLE`. Al renombrar o mover, se mueve el directorio y se actualizan las rutas descendientes dentro de una transacción.

Desde las opciones de una carpeta se puede renombrar, mover o eliminar. Al eliminarla, sus notas van a la papelera. Las notas se pueden arrastrar a una carpeta.

## 6. Papelera

“Eliminar” desde el editor no borra: mueve el `.md` a `vault/trash` y marca la fila. Restaurar vuelve a calcular una ruta segura según la carpeta actual. La eliminación definitiva requiere un diálogo y solo funciona sobre una nota que ya está en papelera.

## 7. Qué protege la vista previa

`react-markdown` no ejecuta HTML arbitrario. `rehype-sanitize` añade una segunda frontera, y los enlaces solo se convierten en clicables si empiezan con `http://`, `https://` o `mailto:`. Un test comprueba que `<script>` y enlaces `javascript:` no se vuelvan ejecutables.

## 8. Cómo funciona la barra visual

La edición ya no muestra el código Markdown. Tiptap convierte el archivo a un documento visual temporal y lo vuelve a convertir a Markdown antes del autoguardado. Por ejemplo:

```text
Negrita      → **texto**
Cursiva      → _texto_
Destacado    → ==texto==
Título       → # texto
Lista        → - texto
Recordar     → :::callout=remember ... :::
Centrar      → :::align=center ... :::
```

Si colocas el cursor y pulsas **Negrita**, el botón queda marcado. Todo lo que escribas después será negrita hasta que vuelvas a pulsarlo. El mismo principio se aplica a cursiva, destacado, listas, tareas, avisos y alineación.

El flujo está separado en estas piezas:

- `src/components/editor/RichTextEditor.tsx` crea el editor y entrega Markdown al autoguardado.
- `src/components/editor/editor-extensions.ts` define imágenes, avisos, alineación y su ida/vuelta Markdown.
- `src/components/editor/FormattingToolbar.tsx` ejecuta comandos y refleja qué formatos están activos.
- `src/components/editor/NoteEditor.tsx` conserva el borrador, el guardado y la selección de imágenes.

La representación visual no se guarda en SQLite ni en un JSON propietario. Solo existe mientras editas; el cuerpo persistido continúa siendo Markdown.

React puede montar y desmontar componentes más de una vez durante sus comprobaciones de desarrollo. Tiptap marca entonces la instancia anterior como destruida. La cinta consulta `editor.isDestroyed` antes de calcular si puede deshacer o rehacer; así no intenta ejecutar comandos sobre esa instancia transitoria y la aplicación no queda en blanco al abrir una nota. La prueba `FormattingToolbar.test.tsx` conserva este caso como regresión.

### Formato en línea frente a formato de bloque

Negrita, cursiva, subrayado, tachado, destacado, código y enlace son **marcas**: pueden afectar una palabra o una parte de una frase. Título, párrafo, lista, tarea, cita, código en bloque y alineación son **bloques**: afectan el párrafo donde está el cursor o todos los párrafos que el usuario seleccionó explícitamente.

La alineación antigua envolvía varios párrafos en un mismo `alignmentBlock`. Al volver a colocar el cursor dentro, cambiar uno actualizaba el contenedor completo. La versión actual usa `textAlign` en cada nodo `paragraph` o `heading` y solo crea directivas `:::align=...` al serializar Markdown. Así la edición es individual sin renunciar a archivos legibles.

Las tablas usan `TableKit`: internamente son filas y celdas editables, pero al guardar vuelven a una tabla Markdown con tuberías (`|`). Los botones contextuales solo aparecen cuando el cursor está dentro de una tabla.

## 9. Qué ocurre al agregar un archivo

1. El editor guarda lo pendiente para asegurar que la nota existe.
2. La interfaz rechaza archivos de más de 100 MB; Rust lo vuelve a comprobar.
3. Rust limpia el nombre y escribe el archivo de forma atómica en `vault/assets/<id>/`.
4. Si es texto, Word o PowerPoint, extrae su contenido para el buscador. Los PDF los lee la interfaz con PDF.js.
5. Una imagen se inserta como `![descripción](/assets/...)`; los demás archivos, como un enlace.
6. Para mostrarlo se usa el protocolo `vault`, que valida la referencia y entrega el archivo por partes. Así un video no se carga entero en memoria.

La doble validación es intencional: la del navegador ofrece un error rápido, pero Rust es la frontera de seguridad real.

## 10. Escritorio y móvil

En escritorio aparecen barra lateral, lista, editor y panel de información cuando hay espacio. Bajo 820 px, Diamnote cambia de flujo: lista → editor a pantalla completa → volver. Una barra inferior y un botón flotante ofrecen objetivos táctiles; `safe-area-inset-*` evita que el sistema tape controles.

## 11. Cómo leer el proyecto en orden

1. `src/domain/entities/note.ts`: contrato principal.
2. `src/domain/repositories/note-repository.ts`: operaciones permitidas.
3. `src/stores/notes-store.ts`: acciones visibles para la interfaz.
4. `src/app/App.tsx`: composición de pantallas y diálogos.
5. `src/components/editor/NoteEditor.tsx`: parte crítica de autoguardado.
6. `src/components/editor/RichTextEditor.tsx`: puente entre la edición visual y Markdown.
7. `src/components/editor/editor-extensions.ts`: nodos visuales y serialización.
8. `src/components/editor/MarkdownPreview.tsx`: renderizado independiente y seguro.
9. `src/domain/repositories/attachment-repository.ts`: contrato de imágenes.
10. `src/infrastructure/tauri/*`: traducción a comandos.
11. `src-tauri/src/notes.rs`: persistencia real.
12. `src-tauri/migrations/`: datos indexados.
13. `src/application/knowledge.ts`: cómo se arma el mapa; `brain-layout.ts` le da forma de cerebro.
14. `src-tauri/src/ai.rs`: cómo se pregunta a Claude.

## 12. Ejercicios para aprender modificándolo

- Cambia los 700 ms del debounce y observa los estados “Editando/Guardando”.
- Añade un filtro de título en `NoteList` sin tocar Rust; después compara con la búsqueda nativa.
- Escribe un test para `countWords` o para otro elemento Markdown.
- Activa Negrita sin seleccionar texto, escribe una frase y desactívala para observar las marcas persistentes.
- Añade un nuevo bloque visual creando una extensión con parser, renderer Markdown y estilos.
- Ejecuta los tests Rust y provoca un rollback en una carpeta temporal.
- Agrega un nuevo tipo de nodo en `buildGraph` y su color; el dibujo no debería cambiar.

## 13. Desarrollo frente a aplicación instalada

`pnpm tauri dev` mantiene una terminal porque allí viven el servidor Vite y el proceso de compilación. Es una herramienta para programar: cerrar esa terminal detiene la aplicación de desarrollo.

El ejecutable instalado ya contiene el frontend compilado. Además usa el subsistema gráfico de Windows, por lo que se inicia directamente sin crear una ventana de CMD. Esta es la opción recomendada para escribir notas normalmente.

## 14. Lo que deliberadamente no se hizo

No hay botones que simulen funciones. Lo que quedó fuera (sincronizar equipos, Android, voz) está en [PROJECT_PLAN.md](PROJECT_PLAN.md).

## 15. Papel, colores, índice y secciones plegables

El error de la hoja corta venía de aplicar `height: 100%` al editor, a su envoltorio y al hijo interno. Eso obligaba al papel a conservar la altura de la ventana aunque el documento fuese mayor. Ahora solo la carcasa ocupa el alto disponible; el papel usa `min-height` y altura natural, por lo que crece con sus nodos. `rich-editor-scroll` desplaza papel y contenido como una sola unidad.

Los formatos nuevos mantienen esta separación:

```text
Interfaz visual
  → atributo validado en un nodo o marca Tiptap
  → directiva Markdown legible
  → archivo .md y autoguardado existentes
```

Ejemplos: `{{color=#b45309}}texto{{/color}}`, `:::divider=amber` y `:::table=blue`. `editor-formatting.ts` valida y convierte esos formatos en ambas direcciones; `enhanced-markdown.ts` los prepara para la vista previa sanitizada.

`DocumentOutline.tsx` recorre los encabezados H1–H3 del documento abierto. Pulsar un nombre mueve el cursor a esa posición. El plegado vive en `collapsible-headings.ts`: una decoración oculta temporalmente los bloques subordinados, pero los nodos siguen presentes y `getMarkdown()` produce exactamente el mismo contenido. Por eso cerrar una sección ordena la vista sin arriesgar los datos.

## 16. Cómo se unen las notas

Cuando escribes `[[Docker básico]]`, el archivo guarda exactamente ese texto. Al guardar, Rust lo encuentra y anota en la tabla `links` que esta nota apunta a “docker basico”. Con esa tabla salen tres cosas: los enlaces recibidos, el mapa y los enlaces “por crear”.

Se enlaza por título porque es legible. El costo es que, al cambiar un título, hay que corregir los enlaces de las demás notas: lo hace `follow_rename` en `notes.rs`.

## 17. Cómo responde la IA

```text
Pregunta
  → palabras importantes
  → FTS5 encuentra notas y archivos relacionados
  → se recortan para no enviar de más
  → se envían a Claude como documentos citables
  → la respuesta llega de a poco, con sus citas
```

Es la idea llamada RAG: primero buscar y después responder. Aquí la búsqueda es por palabras. Si preguntas con términos que no están en tus notas, puede no encontrarlas; por eso también se puede preguntar desde una nota o un curso concretos.

La clave nunca vuelve a la interfaz: esta solo puede guardarla, borrarla o preguntar si existe.
