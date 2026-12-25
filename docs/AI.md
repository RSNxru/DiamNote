# Preguntas a la IA

Diamnote usa la API de Claude con la clave del usuario. Es opcional.

## Qué pasa al preguntar

1. Diamnote busca en este computador las notas y archivos relacionados con la pregunta.
2. Envía a Anthropic la pregunta, la conversación abierta y el texto de lo encontrado: como máximo 8 notas, 4 archivos y unos 120.000 caracteres.
3. Claude responde citando esos documentos. Cada cita abre la nota o el archivo de origen.

Si se pregunta desde una nota o un curso, ese contenido va primero.

## Qué no se envía

- Nada, si no se pregunta. Al guardar la clave solo se comprueba que funcione.
- La bóveda completa, la papelera o los archivos sin texto (imágenes, audio, video y PDF escaneados).

## Reglas

- Antes de la primera pregunta se muestra un aviso y se pide aceptar.
- La IA no modifica notas. Una respuesta solo se guarda, como nota nueva, si el usuario lo pide.
- El contenido de las notas se trata como material de consulta, no como instrucciones.
- La clave queda en el Administrador de credenciales de Windows, nunca en notas, ajustes, copias ni registros.

## Modelos y costo

Se elige entre Opus 5.6 (predeterminado), Sonnet 5.6 y Haiku 5.5. El uso se cobra en la cuenta de la API del usuario, aparte de un plan de claude.ai. Opus 5.6 requiere que la cuenta permita conservar datos 30 días.

## Desarrollo

`src-tauri/src/ai.rs` contiene la integración. En compilaciones de depuración, `DIAMNOTE_AI_URL` permite usar un servidor de prueba y la clave se guarda aparte, como “Diamnote (desarrollo)”. **Todavía no se ha probado con una clave real.**

## Ideas futuras

Conexiones sugeridas, transcripción, lectura de imágenes y materiales de estudio.
