<div align="center">

<img src="src/henry.png" alt="Henry, el caballito del campus" width="146">

# Posgrados UIDE · Henry

**Un campus para acompañar a cada estudiante desde la matrícula hasta la evaluación.**

React 19 &nbsp; · &nbsp; Node.js 24 &nbsp; · &nbsp; Express 5 &nbsp; · &nbsp; SQLite &nbsp; · &nbsp; Ollama

[Conoce a Henry](#conoce-a-henry) · [Galería](#galería) · [Instalación](#instalación) · [Guía técnica](GUIA.md) · [Evidencias](evidencias/)

</div>

![Henry consulta los estudiantes asignados al docente desde su tablero](evidencias/henry-campus.png)

## Conoce a Henry

> **Recorrido sugerido.** Desde el tablero del docente consulta tu grupo con Henry. Luego abre un expediente y compara una sugerencia de redacción con el mensaje original antes de aceptarla.

Un docente pregunta *«¿Cuántos estudiantes existen?»* y Henry responde con el número de estudiantes a su cargo. Desde la misma conversación puede abrir el listado y revisar entregas. Cuando un estudiante pregunta por sus pendientes, Henry consulta su propio expediente.

<table>
<tr><th width="44%">Consulta del docente</th><th>Redacción asistida con Ollama</th></tr>
<tr><td valign="top"><img src="evidencias/henry2.png" alt="Henry responde al profesor y ofrece abrir sus estudiantes"></td><td valign="top"><img src="evidencias/henry-redaccion.png" alt="Borrador original, sugerencia de Henry y controles de revisión"></td></tr>
</table>

| Prueba en el campus | Qué ocurre |
| --- | --- |
| **¿Cuál es mi promedio?** | La aplicación calcula la respuesta a partir de los registros disponibles para el estudiante. |
| **¿Qué diferencia hay entre guardar y confirmar una entrega?** | Henry usa la guía del campus y el modelo local para explicar el proceso. |
| **Mejorar con Henry** en Expedientes | El modelo recibe el texto del borrador. Puedes comparar, descartar o editar la propuesta antes de abrir el correo o WhatsApp. |

Las consultas directas siguen disponibles sin Ollama. Henry no califica, no cambia expedientes y no envía mensajes. Revisa cualquier sugerencia antes de utilizarla.

**Explora su implementación** · [Consultas y modelo](henry.mjs) · [API y sesión](server.mjs) · [Borradores](src/ContactDraft.jsx) · [Pruebas de roles](flujo.mjs)

## Galería

Las capturas se generaron con cuentas ficticias. Pulsa cada imagen para ampliarla.

| Administración · visión general | Docencia · materias y entregas |
| --- | --- |
| ![Resumen administrativo](evidencias/admin-board.png) | ![Panel del docente](evidencias/teacher.png) |
| **Calendario · plazos por materia** | **Coordinación · catálogo académico** |
| ![Calendario mensual](evidencias/agenda-staff.png) | ![Maestrías y materias](evidencias/catalog1366.png) |

<details>
<summary><strong>Ver el campus en pantalla móvil</strong></summary>

<p align="center">
<img width="30%" src="evidencias/student-board.png" alt="Tablero del estudiante">
<img width="30%" src="evidencias/agenda-mobile.png" alt="Calendario móvil">
<img width="30%" src="evidencias/henrystudent.png" alt="Conversación del estudiante con Henry">
</p>
</details>

### Recorrido para una demostración

1. **Administración** crea las cuentas y define el catálogo.
2. **Coordinación** asigna docentes, matricula estudiantes y consulta el riesgo por programa.
3. **Docencia** publica una tarea. **El estudiante** guarda un borrador privado y confirma la entrega.
4. **Docencia** revisa la evidencia, califica y deja comentarios. El estudiante consulta el resultado.
5. **Coordinación** revisa los contactos y descarga el [informe de seguimiento](evidencias/seguimientos.pdf).

## Instalación

Con Node.js 24, ejecuta en una carpeta nueva:

```powershell
git clone https://github.com/JosueRBorja/posgrados-uide-henry.git
Set-Location posgrados-uide-henry
npm ci
npm run build
npm run init
npm start
```

Abre [el campus local](https://127.0.0.1:3443/). La primera inicialización genera claves individuales y un certificado local. En Windows consulta `%LOCALAPPDATA%\PosgradosUIDE\Accesos-iniciales.txt`. No compartas ese archivo.

**IA opcional.** Con Ollama instalado, descarga el modelo una sola vez con `ollama pull qwen3:4b-instruct-2507-q4_K_M`. Mantén Ollama activo en el equipo del servidor. Para comprobar la integración con Chrome y correo simulado, ejecuta en otra terminal:

```powershell
$env:TEST_OLLAMA = '1'
npm test
```

Para probar el registro público primero crea una convocatoria desde coordinación. Las pruebas normales funcionan sin Outlook ni Ollama.

## Volver a iniciar en Windows

Ejecuta `npm run lan` desde este proyecto. Mantén abierta la terminal. Por defecto escucha en el equipo local. Para una red privada, define la variable de entorno `HOST` con la IP del equipo antes de iniciar. El certificado inicial incluye las IP del equipo en el momento de su creación. Verifica su huella antes de usar la cuenta desde un dispositivo nuevo. No publiques el puerto en Internet. Se necesita un certificado de confianza para un despliegue institucional.

Para una instalación nueva ejecuta `npm ci`, `npm run build`, `npm run init` y `npm start`. Por defecto escucha solo en 127.0.0.1, puerto 3443. HOST, PORT y UIDE_DATA permiten cambiar la dirección, el puerto y la carpeta de datos. Tras modificar React ejecuta `npm run build`. Reinicia Node tras cambiar el servidor.

## Cuentas y almacenamiento

En Windows la carpeta predeterminada es %LOCALAPPDATA%\PosgradosUIDE. El comando de inicialización crea Accesos-iniciales.txt una sola vez, junto a campus.sqlite y tls.json. Si el servidor crea una base desde cero sin el comando de inicialización muestra los accesos una sola vez en la terminal. Mantén en privado las claves iniciales y el certificado con su clave privada. Entrega a cada usuario solo su acceso. Para cambiar la contraseña pulsa el avatar superior. El archivo inicial no se actualiza. Elimínalo después de distribuir y cambiar las claves.

SQLite guarda hashes con sal, sesiones de ocho horas, usuarios, postulantes, tareas de seguimiento, actividades, borradores, notas y archivos. El servidor genera copias SQLite consistentes cada 24 horas (la primera, diez minutos después de iniciar) y conserva las 30 más recientes. Administración también puede crear una copia desde Configuración y auditoría. Se guardan en la subcarpeta `backups` de los datos; conserva una copia cifrada fuera del equipo y prueba la restauración antes del uso institucional. Los registros de ejemplo se cargan solo al crear la base. No se importan datos privados antiguos del navegador.

## Flujo académico

1. Administración o coordinación crea una cuenta desde Añadir postulante. Selecciona un profesor activo para cada estudiante. Los nombres y correos deben ser únicos.
2. Tutoría publica actividades individuales o para todos sus postulantes. Administración y coordinación pueden hacerlo para toda la lista. La publicación puede incluir un adjunto. Elige la convocatoria correspondiente o el grupo sin convocatoria.
3. El estudiante abre Entregas y guarda un borrador privado o confirma su trabajo. Se admiten respuestas y archivos de hasta 10 MB. El cierre es a las 23:59 de Ecuador continental.
4. Docentes con acceso revisan la entrega y guardan la nota y comentarios. Una actividad puede incluir una rúbrica ponderada publicada antes de la entrega; al calificar, el sistema calcula la nota sobre 100. El estudiante consulta Ver detalles o el libro de calificaciones.
5. Si una evidencia es rechazada, el reenvío conserva el texto, archivo, decisión, nota y retroalimentación del intento anterior. El historial de evaluaciones queda visible en el expediente de la actividad. El promedio usa los pesos relativos de las actividades calificadas.
6. El avance representa la proporción de actividades enviadas. La decisión final automática es una referencia operativa; valida las reglas académicas de cada programa antes de utilizarla como resolución institucional.

## Verificación

Con Google Chrome instalado, `npm test` compila e inicia una base temporal separada en el puerto 5498. Prueba permisos, publicación grupal, privacidad de borradores, entrega entre sesiones, descarga, calificación, creación de una cuenta y cambio de contraseña.

El catálogo se guarda en SQLite. Los contenidos de los módulos iniciales y algunas estadísticas históricas son de ejemplo. Henry combina consultas directas con un modelo local de Ollama. Antes de usar datos reales todavía se requiere validar las reglas académicas por programa, realizar una revisión de seguridad y privacidad, analizar adjuntos y probar formalmente la restauración de copias.

Referentes de interfaz [Thesis Manager](https://github.com/d-krupke/thesis-manager) y [Moodle Assign](https://github.com/cvaconsulting/moodle-mod_assign).


## Administración de usuarios

Entra como administrador y abre Usuarios. Crea primero al profesor y selecciona sus materias. Al crear o editar cada estudiante, elige su maestría y profesor. Un profesor puede atender a varios estudiantes y cada estudiante tiene un profesor responsable. El profesorado solo puede publicar, descargar y calificar dentro de la matrícula de sus materias. Coordinación puede gestionar las maestrías asignadas. Administración tiene alcance global.

El módulo permite filtrar, editar, restablecer claves y suspender o reactivar cuentas sin eliminar el historial. Los cambios de cuenta cierran sus sesiones. Para modificar tu propio rol o acceso usa otra cuenta administradora. Las claves nuevas deben tener al menos 12 caracteres. La actualización conserva las claves existentes. Cambia las claves de prueba compartidas antes de dar acceso a otras personas.

Para importar estudiantes, descarga la plantilla desde Importar Excel y completa la primera hoja con los nombres exactos de maestrías y profesores activos. Usa hasta 50 filas y 2 MB por libro. Revisa la vista previa y confirma. Si falla una fila se cancela el lote completo. La plantilla no contiene contraseñas: cada cuenta recibe un enlace de activación de un solo uso, válido por 24 horas, y define su propia clave. Configura correo saliente y verifica la cola de invitaciones; una cuenta pendiente puede recibir una nueva invitación desde Usuarios.


## Maestrías y materias

En Administración abre Maestrías y crea un programa con nombre y siglas. Selecciona Crear materia, coloca nombre, código y descripción, elige uno o más profesores y define la matrícula. Cada materia pertenece a una sola maestría, incluso si otra tiene el mismo nombre. Las asignaciones de profesores también aparecen en Usuarios. Asigna coordinación desde Usuarios, editando la cuenta correspondiente.

- Toda la maestría incluye automáticamente a los estudiantes actuales y futuros del programa.
- Elegir estudiantes limita el grupo a las personas seleccionadas. Cambia esa lista desde Editar y asignar.
- Por tutor asignado conserva el comportamiento anterior en las materias migradas. Al pasar a otra modalidad, cada profesor asignado podrá trabajar con el grupo configurado para la materia.
- Trasladar estudiantes cambia la maestría activa, conserva el historial de entregas y elimina las matrículas manuales anteriores. Cada estudiante tiene una maestría activa a la vez.
- Archivar suspende nuevas publicaciones y entregas, pero conserva la evaluación de evidencias ya enviadas. Reactivar conserva las asignaciones. Una materia archivada no se reactiva automáticamente al reactivar su maestría.
- No se permite archivar una materia incluida en una convocatoria abierta. Cierra primero la convocatoria. Tampoco se pueden cambiar requisitos o notas mínimas de una convocatoria abierta con inscritos; crea otra convocatoria para evitar alterar las condiciones vigentes.

La primera actualización crea las tablas degrees, subjects y enrollment y asigna un identificador de materia a las actividades existentes. Las pruebas de integración incluyen altas, cambios de nombre, matrícula manual, traslado, publicación, aislamiento de roles, archivo y reactivación.


## Henry, asistente del campus

En Seguimiento → Acciones, coordinación y administración pueden crear, asignar y reabrir acciones; la persona responsable puede iniciarlas y completarlas. Se guardan fechas, responsables y cambios de estado en la bitácora.

Henry utiliza la sesión de la API para consultar datos de SQLite con el mismo alcance que la pantalla del usuario. Las consultas directas no requieren un modelo. Prueba «¿Cuántos estudiantes existen?», «Estudiantes por maestría», «¿Qué tengo por calificar?» o «¿Cuál es mi promedio?» según tu rol.

Para preguntas abiertas mantén Ollama en ejecución en el equipo servidor con el modelo qwen3:4b-instruct-2507-q4_K_M. El servidor consulta http://127.0.0.1:11434/api/chat, incluso si el navegador está en otro equipo. No hace falta exponer el puerto de Ollama a la red. El chat envía al modelo local la consulta, los últimos cuatro mensajes y contexto limitado del rol. No incluye claves, archivos ni texto de entregas. Limpiar borra la conversación de la interfaz. Las respuestas de IA pueden equivocarse, especialmente si hay muchos registros. Henry no modifica la base.

En Expedientes, abre Preparar contacto y escribe el mensaje. Mejorar con Henry consulta Ollama únicamente con el borrador, sin añadir el expediente, el teléfono o el historial del chat. Revisa los datos antes de elegir Usar sugerencia o Descartar. Puedes cancelar la generación y seguir editando manualmente. El modelo no abre enlaces ni envía mensajes. Los recordatorios automáticos conservan sus plantillas.

Usa npm test para la prueba de roles, activación por invitación, acciones de seguimiento, rúbricas, intentos de entrega y convocatorias. En PowerShell puedes añadir la prueba del chat y los borradores con el modelo local mediante $env:TEST_OLLAMA='1' antes de ejecutar npm test.

