# Almacenamiento y recuperación

## Bóveda

La bóveda se crea bajo `app_data_dir()/vault`:

```text
notes/              notas activas y directorios de carpetas
trash/              notas eliminadas lógicamente
assets/             imágenes locales, separadas por ID de nota
.diamnote/diamnote.db
```

No se usa la carpeta del repositorio para datos personales.

En la prueba real de Windows, Tauri resolvió la bóveda en:

```text
C:\Users\<usuario>\AppData\Roaming\com.diamnote.app\vault
```

La nota creada desde la interfaz apareció tanto en `notes/*.md` como en el índice `.diamnote/diamnote.db`, confirmando que el archivo recuperable y el índice local representan el mismo contenido.

Las imágenes se guardan así:

```text
assets/
└── <uuid-de-la-nota>/
    └── <uuid>-nombre-legible.png
```

El Markdown conserva una referencia estable y recuperable, por ejemplo `![Diagrama](/assets/<uuid-de-la-nota>/diagrama.png)`. React no recibe la ruta privada de Windows: solicita la imagen por su referencia controlada y Rust la lee desde la bóveda.

El tamaño y la alineación permanecen en el título opcional de la imagen, que forma parte de la sintaxis Markdown normal:

```markdown
![Diagrama](/assets/<uuid>/diagrama.png "diamnote:align=center&width=640&height=360")
```

Si otra aplicación no interpreta esos metadatos, la imagen sigue siendo una imagen Markdown válida. Diamnote limita las dimensiones recuperadas entre 50 y 2400 píxeles.

## Formato de nota

```markdown
---
id: 7b9d…
title: Introducción a Docker
createdAt: 2026-07-23T20:00:00.000Z
updatedAt: 2026-07-23T20:15:00.000Z
tags: []
---

# Introducción a Docker
```

Al actualizar una nota creada por Diamnote, los campos desconocidos del front matter se conservan. La importación de notas externas aún no está implementada.

Los formatos visuales comunes siguen siendo Markdown estándar (`**negrita**`, `_cursiva_`, encabezados y listas). Las funciones que Markdown común no representa, como alineación y avisos, usan directivas de texto legibles:

```markdown
:::callout=tip
Guarda una copia antes de experimentar.
:::

:::align=center
Texto centrado
:::

{{color=#b45309}}Texto ámbar{{/color}}

{{highlight=#fde68a}}Destacado personalizado{{/highlight}}

:::divider=amber
:::

:::table=blue

| Tema   | Estado |
| ------ | ------ |
| Editor | Listo  |
| :::    |
```

Estas directivas son texto plano: si otro editor no las interpreta, el contenido continúa visible y recuperable. El plegado de encabezados y el índice son estados de presentación y no añaden datos al archivo.

## Escritura segura

1. Validar ruta relativa y unirla a una raíz controlada.
2. Escribir un temporal oculto en el mismo directorio.
3. Ejecutar `sync_all`.
4. Mover el original a respaldo temporal.
5. Renombrar el temporal al destino.
6. Actualizar SQLite en transacción.
7. Borrar respaldo al confirmar o restaurarlo al fallar.

Esto evita truncar el archivo anterior ante fallos de escritura. La coordinación entre archivo y SQLite usa compensación porque ambos no comparten una transacción distribuida.

La escritura de cada imagen también usa un archivo temporal sincronizado y un reemplazo atómico. Al borrar definitivamente una nota desde la papelera, se elimina además su carpeta de imágenes; si la base de datos no confirma la eliminación, ambos elementos se restauran.

## Reconstrucción futura

El front matter permite recorrer `notes/**/*.md`, validar/asignar IDs, recalcular hashes y regenerar el índice. La herramienta automática de reconstrucción pertenece a Fase 5 y todavía no existe.
