# Google Drive

Diamnote no se conecta a Google ni pide permisos de cuenta.

## Lo que sí puedes hacer

En Configuración → Copias → Cambiar carpeta, elige una carpeta de Google Drive para computadores. Las copias de seguridad quedan ahí y Drive las sube. Es un respaldo: no mantiene dos equipos al día.

No pongas la bóveda misma dentro de Drive: la base de datos puede dañarse si se sincroniza mientras está en uso.

## Si se hace una integración directa

Usaría OAuth para aplicaciones instaladas con PKCE, el navegador del sistema y permisos mínimos. Los tokens irían en almacenamiento seguro nativo. Los conflictos conservarían ambas versiones.
