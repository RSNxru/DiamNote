# Almacenamiento y recuperación

## Bóveda

La bóveda se crea bajo `app_data_dir()/vault`:

```text
notes/              notas activas y directorios de carpetas
trash/              notas eliminadas lógicamente
.diamnote/diamnote.db
```

No se usa la carpeta del repositorio para datos personales.

En la prueba real de Windows, Tauri resolvió la bóveda en:

```text
C:\Users\<usuario>\AppData\Roaming\com.diamnote.app\vault
```

La nota creada desde la interfaz apareció tanto en `notes/*.md` como en el índice `.diamnote/diamnote.db`, confirmando que el archivo recuperable y el índice local representan el mismo contenido.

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

## Escritura segura

1. Validar ruta relativa y unirla a una raíz controlada.
2. Escribir un temporal oculto en el mismo directorio.
3. Ejecutar `sync_all`.
4. Mover el original a respaldo temporal.
5. Renombrar el temporal al destino.
6. Actualizar SQLite en transacción.
7. Borrar respaldo al confirmar o restaurarlo al fallar.

Esto evita truncar el archivo anterior ante fallos de escritura. La coordinación entre archivo y SQLite usa compensación porque ambos no comparten una transacción distribuida.

## Reconstrucción futura

El front matter permite recorrer `notes/**/*.md`, validar/asignar IDs, recalcular hashes y regenerar el índice. La herramienta automática de reconstrucción pertenece a Fase 5 y todavía no existe.
