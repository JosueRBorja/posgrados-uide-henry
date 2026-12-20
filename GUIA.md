# Campus de posgrados UIDE

## Arquitectura y decisiones

React y Vite generan la interfaz. Express sirve el frontend compilado y la API en el mismo origen HTTPS. Node 24 incorpora SQLite y permite ejecutar el sistema sin servidor de bases de datos adicional. La base usa WAL, claves foráneas, consultas parametrizadas y transacciones. Esta instalación está pensada para un único proceso. Dos servidores sobre la misma base podrían competir por los envíos.

```mermaid
flowchart LR
  A[Navegador React] -->|HTTPS y cookie| B[Express]
  B --> C[Permisos por rol y programa]
  C --> D[(SQLite)]
  C --> E[PDFKit y Excel]
  C --> F[Henry]
  F --> G[Ollama opcional]
  D --> H[Cola de avisos]
  H --> I[Microsoft Graph o SMTP]
```

## Modelo de datos

```mermaid
erDiagram
  USERS ||--o{ SESSIONS : autentica
  USERS ||--o| APPLICANTS : perfil
  DEGREES ||--o{ SUBJECTS : contiene
  DEGREES ||--o{ CALLS : convoca
  CALLS ||--o{ CURRICULUM : exige
  SUBJECTS ||--o{ CURRICULUM : integra
  SUBJECTS ||--o{ ENROLLMENT : seleccion
  USERS ||--o{ ENROLLMENT : matricula
  APPLICANTS ||--o{ ACTIVITIES : entrega
  USERS ||--o{ CONTACTS : seguimiento
  ACTIVITIES }o--o{ FILES : adjuntos
  APPLICANTS ||--o{ EVENTS : historial
  APPLICANTS ||--o{ OUTBOX : avisos
```

El diagrama incluye relaciones lógicas. Las referencias en documentos JSON, el nombre de postulante en events y el correo de outbox se resuelven desde la aplicación. Los BLOB se descargan por ID solo después de comprobar la sesión y el alcance. Las cuentas tienen nombres y correos únicos. El catálogo permite materias del mismo nombre en programas distintos. Las tablas se crean al arrancar desde server.mjs, catalog.mjs, accounts.mjs y tracking.mjs. seed.mjs incluye datos ficticios. No se inventan fechas de inscripción o revisiones anteriores a la migración.

## Responsabilidades

- Administración gestiona cuentas, catálogo, convocatorias, expedientes, auditoría, parámetros y reportes globales.
- Coordinación crea programas y queda vinculada a ellos. Gestiona los cursos, convocatorias, actividades, revisiones e inscritos de sus programas.
- Tutoría accede a su cartera y grupos autorizados, revisa entregas y registra gestiones con adjuntos.
- El postulante crea su cuenta desde una convocatoria abierta, completa su perfil, entrega documentos y responde a compromisos desde su expediente.

## Cómo demostrar el sistema

1. Entra con coordinación. En Maestrías crea un programa y una materia con matrícula automática. Asigna un profesor. En Convocatorias crea un periodo que incluya hoy y los próximos 15 días. Define nota mínima, tutor, cursos y requisitos. La instalación inicial no abre convocatorias públicas por defecto.
2. Abre otra sesión de navegador. Usa Crear cuenta de postulante con correo de prueba, programa y convocatoria. Actualiza el perfil desde Mi perfil y seguimiento.
3. Entra como tutor. Publica un proyecto para esa materia y convocatoria. Elige peso y plazo. En Expedientes registra un contacto sin respuesta. Consulta el semáforo.
4. Como estudiante responde al contacto, guarda un borrador, revisa y confirma la entrega. Como tutor revisa el archivo, recházalo con comentarios y comprueba que admite corrección antes del cierre. Aprueba el reenvío.
5. Abre Reportes y descarga la matriz y el informe de seguimientos. En Expedientes descarga el documento individual. En Administración verifica los eventos y la cola de correo. Explica cómo se restringe el acceso entre programas.
6. Cada integrante debe explicar su aporte real. Preparar antes de la defensa el nombre, módulos, decisiones y pruebas que realizó cada persona.

## Reglas académicas y riesgo

- Avance = entregas confirmadas / actividades del proceso × 100. Una evidencia rechazada cuenta como entregada pero requiere corrección. Cumplimiento del tablero excluye rechazadas. La nota ponderada usa la suma de nota por peso dividida por la suma de pesos. En el expediente las notas pendientes aportan cero, en el promedio de notas publicadas se excluyen. Los pesos son relativos.
- Aprobación exige evidencias aceptadas, al menos una actividad por curso requerido y superar o igualar los mínimos del curso y convocatoria. Los requisitos textuales los verifica la persona revisora. Sin convocatoria se usa un mínimo de 70. Las rúbricas son opcionales, se publican antes de la entrega y deben sumar 100 %; el sistema guarda cada evaluación y cada intento.
- Alto si hay retraso, inactividad desde la inscripción, edición de perfil, entrega o respuesta durante 14 días, o el último contacto está sin respuesta. Medio si hay pendientes o el avance es inferior al 50 %. Bajo en los demás casos y al aprobar. Cada indicador incluye los factores que lo activaron; es una alerta de seguimiento, no una sanción ni una decisión académica. Un aviso de proximidad destaca los próximos 5 días. Administración puede modificar estos tres parámetros.
- Las alertas de entrega se calculan según Ecuador continental a 15, 10, 5, 3 y 1 días. El servidor comprueba los plazos al arrancar, tras operaciones POST y en su ciclo habitual de un minuto. Sin transporte, solo se guardan en SQLite. La prueba usa un receptor SMTP local y desactiva el ciclo periódico.

### Interrupciones y revisión de la cola

Cada actividad individual, fecha límite y anticipación tiene una clave única. La fecha de revisión se guarda en la misma transacción que los avisos. Al reanudar se recupera el hito más reciente que aún sirva. Si el servidor pasó de 16 a 4 días restantes, genera un solo aviso del hito de 5 con el texto «Faltan 4 días». Se omiten los hitos previos a la asignación. Para actividades antiguas sin fecha de asignación, el primer control establece la referencia. No se reconstruyen interrupciones anteriores a ese control.

Antes de entregar se comprueban la cuenta, la matrícula, la convocatoria, el plazo y la entrega. Las entregas rechazadas pueden volver a requerir aviso. Se descartan avisos vencidos o superados por otro hito. Outlook mantiene el límite de la sesión actual. Al reconectar no recupera mensajes ya encolados en una sesión anterior. SMTP puede procesar la cola pendiente. Revísala antes de configurar un transporte real.

Administración puede revisar los últimos 100 registros en Correo. Un rechazo temporal explícito o un fallo de conexión previo al envío permite reintentar después de diez minutos. «Por verificar» indica que se reservó el mensaje y podría haberse enviado. Si persiste tras un corte, revisa los registros del proveedor antes de contactar manualmente. «Rechazado» requiere revisar la cuenta y el proveedor. La aplicación evita repetir automáticamente envíos inciertos. Esto puede dejar algún aviso sin entregar. La aceptación del proveedor tampoco garantiza recepción en la bandeja.

### Contacto manual

En Expedientes, abre el estudiante y elige Preparar contacto. Revisa destinatario, autorización y texto. El correo abre el cliente local. WhatsApp admite móviles ecuatorianos y números internacionales con +. La validación solo comprueba el formato. Abrir el enlace comparte el número y el borrador con WhatsApp y puede dejar datos en el historial. Evita información sensible. Confirma el envío en la aplicación que elijas y registra después el resultado en Registrar seguimiento. Preparar el borrador no crea un contacto ni acredita entrega.

## Outlook y Microsoft 365

La ejecución normal conserva los correos en SQLite sin mandarlos. La prueba automatizada utiliza exclusivamente un receptor SMTP temporal local. Para correo real se necesita una aplicación de cliente público en Microsoft Entra, con permiso delegado Mail.Send y flujo de dispositivo habilitado. El tipo de cuenta admitido debe coincidir con la cuenta que se utilizará. Si la organización restringe este permiso se requiere intervención de su administrador.

En una terminal PowerShell, detén primero el servidor normal. Configura el identificador público de la aplicación, no una contraseña. Opcionalmente define MS_TENANT_ID para una organización específica.

```powershell
$env:MS_CLIENT_ID = 'IDENTIFICADOR-DE-LA-APLICACION'
npm run outlook
```

Sigue el enlace y código que muestra Microsoft en la terminal. La sesión se conserva en memoria. Outlook solo procesa eventos nuevos de esa ejecución y omite destinatarios de ejemplo. Para probar usa una cuenta de destino bajo tu control. Al reiniciar es necesario autorizar nuevamente. Los correos de ejecuciones anteriores no se envían retroactivamente. El adaptador SMTP alternativo usa SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS y SMTP_FROM. Nunca subas valores secretos.

Referencias de Microsoft sobre [inicio mediante código de dispositivo](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-device-code) y [envío de correo con Microsoft Graph](https://learn.microsoft.com/en-us/graph/api/user-sendmail?view=graph-rest-1.0).

## Validación y límites

El servidor crea copias SQLite cada 24 horas, guarda las 30 más recientes y ofrece una copia manual a administración. Las copias locales no cubren la pérdida del equipo; conserva también una copia cifrada externa y ensaya un procedimiento de restauración.

Ejecuta `npm test` con Chrome instalado. La prueba crea datos aislados, arranca HTTPS en 5498 y un servidor SMTP en un puerto aleatorio de loopback. La carpeta evidencias contiene muestras de prueba, no expedientes reales. Para producción se necesita certificado de confianza, protección del disco, análisis de adjuntos, restauración probada y revisión de seguridad y privacidad. La bitácora reside en la misma base, sin firma externa contra alteraciones de un administrador de disco.

