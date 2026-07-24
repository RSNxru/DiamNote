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

## 8. Escritorio y móvil

En escritorio aparecen barra lateral, lista, editor y panel de información cuando hay espacio. Bajo 820 px, Diamnote cambia de flujo: lista → editor a pantalla completa → volver. Una barra inferior y un botón flotante ofrecen objetivos táctiles; `safe-area-inset-*` evita que el sistema tape controles.

## 9. Cómo leer el proyecto en orden

1. `src/domain/entities/note.ts`: contrato principal.
2. `src/domain/repositories/note-repository.ts`: operaciones permitidas.
3. `src/stores/notes-store.ts`: acciones visibles para la interfaz.
4. `src/app/App.tsx`: composición de pantallas y diálogos.
5. `src/components/editor/NoteEditor.tsx`: parte crítica de autoguardado.
6. `src/infrastructure/tauri/*`: traducción a comandos.
7. `src-tauri/src/commands.rs`: persistencia real.
8. `src-tauri/migrations/001_initial.sql`: datos indexados.

## 10. Ejercicios para aprender modificándolo

- Cambia los 700 ms del debounce y observa los estados “Editando/Guardando”.
- Añade un filtro de título en `NoteList` sin tocar Rust; después compara con la búsqueda nativa.
- Escribe un test para `countWords` o para otro elemento Markdown.
- Cuando el toolchain esté instalado, ejecuta los tests Rust y provoca un rollback en una carpeta temporal.
- Antes de Fase 1B, intenta implementar una clase que cumpla `KnowledgeGraphService` solo con datos en memoria: comprobarás por qué el dominio no depende del renderizador.

## 11. Lo que deliberadamente no se hizo

No hay botones que simulen Drive, IA o el grafo. “Mi cerebro” aparece deshabilitado y la configuración impide elegirlo como inicio. Evitar funciones falsas hace que el estado del producto sea comprensible y reduce deuda técnica.
