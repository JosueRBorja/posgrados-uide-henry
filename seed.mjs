const sampleDate=offset=>new Date(Date.now()-18000000+offset*86400000).toISOString().slice(0,10);

export const initialApplicants = [
  { name: 'Lucía Figueroa', email: 'lucia.figueroa@email.com', program: 'Administración de Empresas', progress: 41, status: 'Requiere atención', due: '18 dic', initials: 'LF', color: 'rose', tutor: 'Mateo Vega' },
  { name: 'Mateo Ruiz', email: 'mateo.ruiz@email.com', program: 'Transformación Digital', progress: 82, status: 'En curso', due: '20 dic', initials: 'MR', color: 'blue', tutor: 'Lucía Cárdenas' },
  { name: 'Valentina Cruz', email: 'valentina.cruz@email.com', program: 'Educación y Tecnología', progress: 100, status: 'Aprobado', due: 'Completado', initials: 'VC', color: 'lilac', tutor: 'Mateo Vega' },
  { name: 'Diego Paredes', email: 'diego.paredes@email.com', program: 'Administración de Empresas', progress: 68, status: 'En revisión', due: '22 dic', initials: 'DP', color: 'mint', tutor: 'Lucía Cárdenas' },
  { name: 'Camila Ortega', email: 'camila.ortega@email.com', program: 'Derecho Financiero', progress: 29, status: 'Requiere atención', due: '23 dic', initials: 'CO', color: 'peach', tutor: 'Sara Ponce' },
];
export const demoUsers = [
  { email: 'admin@uide-demo.ec', name: 'Miguel Herrera', role: 'Administrador', initials: 'MH' },
  { email: 'coordinacion@uide-demo.ec', name: 'Andrea Morales', role: 'Coordinadora', initials: 'AM' },
  { email: 'tutor@uide-demo.ec', name: 'Mateo Vega', role: 'Tutor', initials: 'MV' },
  { email: 'estudiante@uide-demo.ec', name: 'Lucía Figueroa', role: 'Postulante', initials: 'LF' },
];
export const studentDeliverables = [
  { id: 'proposal', title: 'Propuesta de tema de investigación', course: 'Metodología de investigación', due: 'Mañana', dueDate: sampleDate(1), daysLeft: 1, status: 'Pendiente', recipient: 'Lucía Figueroa', instructor: 'Mateo Vega', instructions: 'Entrega el tema delimitado, la pregunta de investigación y una justificación breve. Incluye al menos tres fuentes académicas recientes.' },
  { id: 'case-study', title: 'Análisis de caso estratégico', course: 'Pensamiento estratégico', due: 'En cuatro días', dueDate: sampleDate(4), daysLeft: 4, status: 'En progreso', recipient: 'Lucía Figueroa', instructor: 'Mateo Vega', instructions: 'Analiza el caso con una matriz FODA y plantea dos alternativas de acción respaldadas por evidencia.' },
  { id: 'project-draft', title: 'Borrador del proyecto integrador', course: 'Proyecto integrador', due: 'En nueve días', dueDate: sampleDate(9), daysLeft: 9, status: 'Por iniciar', recipient: 'Lucía Figueroa', instructor: 'Mateo Vega', instructions: 'Presenta el planteamiento del problema, objetivos y un primer esquema del marco de referencia.' },
  { id: 'diagnostic-essay', title: 'Reflexión sobre integridad académica', course: 'Metodología de investigación', due: 'Vencida', dueDate: sampleDate(-3), daysLeft: -3, status: 'Calificada', recipient: 'Lucía Figueroa', instructor: 'Mateo Vega', submittedAt: '15 dic · 16:42', fileName: 'reflexion_integridad.pdf', grade: 94, feedback: 'Buen análisis y uso de fuentes. Revisa el formato de dos referencias.' },
  { id: 'strategy-forum', title: 'Foro: decisiones basadas en evidencia', course: 'Pensamiento estratégico', due: 'Vencida', dueDate: sampleDate(-4), daysLeft: -4, status: 'Entregada', recipient: 'Lucía Figueroa', instructor: 'Mateo Vega', submittedAt: '14 dic · 19:08', fileName: '', submissionText: 'Contrastaría los datos de ventas con entrevistas a clientes antes de ampliar el programa. Así se pueden identificar sesgos en la muestra.', grade: null, feedback: '' },
];
export const initialTasks = [
  { id: 'camila-contact', title: 'Contactar por documentos pendientes', applicant: 'Camila Ortega', program: 'Derecho Financiero', type: 'Seguimiento', due: 'Hoy · 17 dic', daysLeft: 0, assignee: 'Sara Ponce', status: 'Sin respuesta', priority: 'Urgente' },
  { id: 'lucia-review', title: 'Revisar proyecto integrador', applicant: 'Lucía Figueroa', program: 'Administración de Empresas', type: 'Revisión de evidencia', due: 'Mañana · 18 dic', daysLeft: 1, assignee: 'Mateo Vega', status: 'Por revisar', priority: 'Urgente' },
  { id: 'diego-followup', title: 'Confirmar recepción de observaciones', applicant: 'Diego Paredes', program: 'Administración de Empresas', type: 'Seguimiento', due: '22 dic', daysLeft: 5, assignee: '', status: 'Pendiente', priority: 'Planificada' },
];
export const team = [
  { name: 'Lucía Cárdenas', role: 'Tutora' },
  { name: 'Mateo Vega', role: 'Tutor' },
  { name: 'Sara Ponce', role: 'Tutora' },
  { name: 'Andrea Morales', role: 'Coordinadora' },
];
export const studentCourses = [
  { name: 'Metodología de investigación', code: 'Módulo 01', grade: 89, progress: 72, theme: 'sand', updated: 'Actualizado hoy', grades: [{ name: 'Diagnóstico inicial', grade: 94 }, { name: 'Fichas bibliográficas', grade: 88 }, { name: 'Propuesta de tema', grade: 85 }] },
  { name: 'Pensamiento estratégico', code: 'Módulo 02', grade: 95, progress: 100, theme: 'berry', updated: 'Actualizado ayer', grades: [{ name: 'Análisis de caso', grade: 96 }, { name: 'Foro académico', grade: 94 }, { name: 'Evaluación del módulo', grade: 95 }] },
  { name: 'Herramientas para la investigación', code: 'Módulo 03', grade: 78, progress: 54, theme: 'plum', updated: 'Actualizado el 15 dic', grades: [{ name: 'Taller de fuentes', grade: 82 }, { name: 'Búsqueda académica', grade: 74 }, { name: 'Ejercicio práctico', grade: 78 }] },
  { name: 'Proyecto integrador', code: 'Módulo 04', grade: 96, progress: 38, theme: 'olive', updated: 'Actualizado el 16 dic', grades: [{ name: 'Planteamiento', grade: 98 }, { name: 'Marco inicial', grade: 94 }, { name: 'Avance del proyecto', grade: 96 }] },
];
export const programs = [
  { initials: 'MBA', name: 'Administración de Empresas', count: 48, progress: 76, color: 'purple' },
  { initials: 'TD', name: 'Transformación Digital', count: 36, progress: 62, color: 'green' },
  { initials: 'ET', name: 'Educación y Tecnología', count: 27, progress: 89, color: 'orange' },
  { initials: 'DF', name: 'Derecho Financiero', count: 17, progress: 43, color: 'blue' },
];
