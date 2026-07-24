# Inteligencia artificial futura

La IA pertenece a Fase 6 y no hay SDK, proveedor, clave, backend ni botón falso en Fase 1A.

## Casos previstos

Resúmenes, materiales de estudio, diagramas, conexiones sugeridas, OCR, transcripción, embeddings y consultas RAG.

## Reglas de privacidad

- Confirmación antes de enviar contenido a un proveedor remoto.
- Resultado con fuentes, notas utilizadas, fecha, modelo y proveedor.
- Guardar como nota nueva; no reemplazar el original silenciosamente.
- Conexiones sugeridas diferenciadas y aceptables/rechazables.
- Posibilidad de proveedor local detrás de `KnowledgeProcessor`.

## Arquitectura posible

Un servicio separado podría usar Python/FastAPI y una base vectorial, pero no debe añadirse al cliente MVP. La elección dependerá de privacidad, costo medido y soporte multiplataforma.
