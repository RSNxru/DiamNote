# Guía para entender qué se construyó

Esta guía está pensada para leer el proyecto sin tener que aceptar una “caja negra”. Explica las ideas primero y luego señala los archivos donde puedes comprobarlas.

## 1. La idea central: dos copias con responsabilidades distintas

Una nota no vive solamente en una base de datos. Diamnote guarda:

1. **El conocimiento recuperable** en un archivo Markdown legible por cualquier editor.
2. **El índice rápido** en SQLite para listar, buscar, filtrar y relacionar notas.

Si algún día el índice se pierde, los `.md` siguen conteniendo ID, título, fechas, etiquetas básicas y cuerpo. La reconstrucción automática del índice es una fase futura, pero el formato ya la hace posible.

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
- `src-tauri/src/commands.rs`: coordinación archivo + transacción.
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

React desconoce rutas absolutas y SQL. Las entidades del dominio desconocen React. Por eso un futuro proveedor de Drive o una biblioteca de grafo no obliga a reescribir el editor.

## 4. Cómo se representa una nota

En TypeScript, `Note` describe lo que consume la UI y Zod valida datos que cruzan la frontera nativa. En Rust, una estructura equivalente se serializa con nombres camelCase.

El ID UUID es la identidad; el título y la ubicación pueden cambiar sin cambiar ese ID. El nombre físico añade los primeros ocho caracteres del ID:

```text
introduccion-a-docker-a1b2c3d4.md
```

Esto mantiene rutas comprensibles y evita colisiones entre títulos iguales.

## 5. Carpetas sin ciclos

Cada carpeta tiene un `parentId`. Antes de mover una carpeta, Rust recorre los padres del destino. Si encuentra el ID de la carpeta que se está moviendo, rechaza la operación con `FOLDER_CYCLE`. Al renombrar o mover, se mueve el directorio y se actualizan las rutas descendientes dentro de una transacción.

La interfaz de Fase 1A permite crear raíz/subcarpeta y renombrar. El comando nativo para mover carpetas ya está preparado, aunque todavía no hay interacción de arrastrar y soltar.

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

## 9. Qué ocurre al agregar una imagen

1. El editor fuerza el guardado pendiente para asegurar que la nota existe.
2. La interfaz admite PNG, JPG, GIF o WebP y rechaza más de 10 MB.
3. Rust vuelve a comprobar tamaño, firma binaria, UUID de la nota y ruta.
4. La imagen se escribe atómicamente en `vault/assets/<id-de-nota>/`.
5. El editor inserta un nodo visual y lo serializa como `![descripción](/assets/...)`.
6. Al arrastrar los tiradores o usar los botones S/M/L y alineación, esos datos se guardan en el título Markdown `diamnote:` de la imagen.
7. El editor y la vista previa solicitan la referencia al repositorio sin exponer la ruta privada del sistema.

La doble validación es intencional: la comprobación del navegador ofrece un error rápido, pero Rust es la frontera de seguridad real.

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
11. `src-tauri/src/commands.rs`: persistencia real.
12. `src-tauri/migrations/001_initial.sql`: datos indexados.

## 12. Ejercicios para aprender modificándolo

- Cambia los 700 ms del debounce y observa los estados “Editando/Guardando”.
- Añade un filtro de título en `NoteList` sin tocar Rust; después compara con la búsqueda nativa.
- Escribe un test para `countWords` o para otro elemento Markdown.
- Activa Negrita sin seleccionar texto, escribe una frase y desactívala para observar las marcas persistentes.
- Añade un nuevo bloque visual creando una extensión con parser, renderer Markdown y estilos.
- Cuando el toolchain esté instalado, ejecuta los tests Rust y provoca un rollback en una carpeta temporal.
- Antes de Fase 1B, intenta implementar una clase que cumpla `KnowledgeGraphService` solo con datos en memoria: comprobarás por qué el dominio no depende del renderizador.

## 13. Desarrollo frente a aplicación instalada

`pnpm tauri dev` mantiene una terminal porque allí viven el servidor Vite y el proceso de compilación. Es una herramienta para programar: cerrar esa terminal detiene la aplicación de desarrollo.

El ejecutable instalado ya contiene el frontend compilado. Además usa el subsistema gráfico de Windows, por lo que se inicia directamente sin crear una ventana de CMD. Esta es la opción recomendada para escribir notas normalmente.

## 14. Lo que deliberadamente no se hizo

No hay botones que simulen Drive, IA o el grafo. “Mi cerebro” aparece deshabilitado y la configuración impide elegirlo como inicio. Evitar funciones falsas hace que el estado del producto sea comprensible y reduce deuda técnica.

Las notas de voz requieren permisos de micrófono, un formato de audio portable, reproducción local y gestión como adjunto; pertenecen a la Fase 3. Convertir voz a texto requiere además un motor de transcripción, local o remoto, y por la regla del proyecto no se implementa antes de la Fase 6.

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

No se añadió un globo “IA” sin acciones. Hacerlo confundiría una promesa futura con una función disponible y rompería el límite de Fase 6. El grupo Herramientas contiene solo acciones reales: índice y expansión de secciones.
