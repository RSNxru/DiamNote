# Arquitectura

## Principios

- Local-first y offline-first: ninguna operación básica depende de red.
- Markdown recuperable como copia principal del conocimiento.
- SQLite como índice transaccional, no como formato propietario único.
- Dependencias dirigidas hacia el dominio.
- Errores de infraestructura traducidos antes de llegar al usuario.
- Grafo, nube e IA detrás de adaptadores futuros.

## Capas

```text
Presentación (React, CodeMirror, componentes)
                  ↓
Aplicación (stores y validaciones de entrada)
                  ↓
Dominio (entidades, errores, interfaces)
                  ↓
Infraestructura TypeScript (adaptadores Tauri)
                  ↓ IPC validado
Infraestructura Rust (comandos y coordinación)
             ↙                 ↘
        Markdown              SQLite
```

La presentación importa contratos y acciones, nunca `rusqlite`. Los comandos nativos reciben DTO serializables y devuelven entidades camelCase validadas por Zod.

## Estado

`notes-store.ts` conserva colección, carpetas, filtro, búsqueda y selección. `settings-store.ts` conserva apariencia. El borrador del editor permanece local al editor para evitar que cada pulsación vuelva a renderizar toda la aplicación.

## Persistencia

Los comandos abren una conexión breve, activan claves foráneas, WAL y `synchronous=FULL`, y aplican migraciones idempotentes. Las operaciones que afectan archivo + índice implementan compensación: si el segundo paso falla, restauran el archivo anterior.

## Tauri y mínimo privilegio

La ventana solo recibe `core:default`; no se exponen plugins genéricos de shell o sistema de archivos. Las únicas operaciones nativas son los comandos registrados en `lib.rs`. React nunca recibe la ruta del sistema salvo la información de diagnóstico de inicialización, que no se muestra normalmente.

## Límites futuros

- **Grafo:** `KnowledgeGraphService` derivará nodos/aristas de la jerarquía y un adaptador visual los renderizará.
- **Drive:** `CloudStorageProvider` sincronizará archivos ya confirmados localmente.
- **IA:** `KnowledgeProcessor` producirá resultados con fuentes y nunca modificará notas sin confirmación.
