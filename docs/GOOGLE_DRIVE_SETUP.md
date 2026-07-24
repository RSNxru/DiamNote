# Google Drive — planificación de Fase 2

No existe integración real ni credenciales de Google en el proyecto actual.

La fase futura implementará un `CloudStorageProvider` con OAuth para aplicaciones instaladas, PKCE, navegador del sistema y alcance mínimo. Los tokens deberán permanecer en almacenamiento seguro nativo, nunca en `localStorage`, archivos `.env` versionados ni logs.

Drive será respaldo/sincronización de la bóveda local, no una API consultada en cada pulsación. La cola manejará offline, reintentos, hashes, dispositivos, eliminaciones y conflictos conservando ambas versiones.

Antes de comenzar habrá que registrar clientes separados cuando la plataforma lo requiera, definir URIs de retorno Tauri/móvil y crear una matriz de amenazas. Este archivo no es una guía de credenciales porque la fase no está autorizada.
