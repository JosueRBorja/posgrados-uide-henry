import FollowUp from './FollowUp';
import {downloadReport} from './report';
import {campusDay,shift} from '../calendar.mjs';
import Agenda,{Tabs} from './Agenda';
import TeacherBoard,{Notices,modulesFor} from './Teacher.jsx';
import {Process,Indicators,Risk} from './Process';
import henry from './henry.png';
import Catalog from './Catalog';
import Users,{UserDialog} from './Users';
import { api, addFile } from './api';
import { SubmitWork, Attachment, FileField } from './Work';
import { useEffect, useRef, useState } from 'react';

function mean(items) {
  const graded = items.filter(item=>Number.isFinite(item.grade));
  return graded.length ? (graded.reduce((total,item)=>total+item.grade*(item.weight||1),0)/graded.reduce((n,item)=>n+(item.weight||1),0)).toFixed(1) + '%' : 'Sin nota';
}

function coursesFor(items, studentCourses) {
  return studentCourses.map(course=>{
    const list=items.filter(item=>item.subjectId===course.id);
    const grades=list.filter(item=>item.grade!=null).map(item=>({id:item.id,name:item.title,feedback:item.feedback,grade:item.grade,weight:item.weight}));
    const done=list.filter(item=>item.submittedAt).length;
    return {...course,grades,grade:mean(grades),updated:done+' de '+list.length+' entregadas',progress:list.length ? Math.round(done*100/list.length) : 0};
  });
}

const courseModules = {
  'Metodología de investigación': [
    { title: 'Fundamentos de investigación', status: 'Completado', summary: 'Diferencia enfoques, tipos y etapas de una investigación académica.', lessons: ['Enfoques cuantitativo y cualitativo', 'Ética e integridad académica', 'Estructura de un proyecto'] },
    { title: 'Búsqueda y revisión de fuentes', status: 'Completado', summary: 'Construye una estrategia de búsqueda y evalúa la calidad de las fuentes.', lessons: ['Bases de datos académicas', 'Descriptores y operadores', 'Criterios de actualidad y relevancia'] },
    { title: 'Problema y objetivos', status: 'En curso', summary: 'Delimita un problema viable y formula objetivos medibles.', lessons: ['Delimitación del tema', 'Pregunta de investigación', 'Objetivo general y objetivos específicos'] },
    { title: 'Propuesta de investigación', status: 'Por iniciar', summary: 'Integra el tema, la justificación y los objetivos en una propuesta.', lessons: ['Justificación y alcance', 'Cronograma inicial', 'Presentación de la propuesta'] },
  ],
  'Pensamiento estratégico': [
    { title: 'Análisis del entorno', status: 'Completado', summary: 'Reconoce factores externos que influyen en las decisiones organizacionales.', lessons: ['Entorno competitivo', 'Análisis PESTEL', 'Mapa de actores'] },
    { title: 'Diagnóstico estratégico', status: 'Completado', summary: 'Evalúa capacidades internas y formula alternativas con evidencia.', lessons: ['Recursos y capacidades', 'Análisis FODA', 'Priorización de desafíos'] },
    { title: 'Decisiones y ejecución', status: 'Completado', summary: 'Convierte una estrategia en objetivos, indicadores y acciones.', lessons: ['Mapa estratégico', 'Indicadores de gestión', 'Seguimiento de resultados'] },
  ],
  'Herramientas para la investigación': [
    { title: 'Fuentes y gestores bibliográficos', status: 'Completado', summary: 'Localiza literatura científica y organiza referencias de forma consistente.', lessons: ['Repositorios académicos', 'Gestión de referencias', 'Normas de citación'] },
    { title: 'Diseño de instrumentos', status: 'En curso', summary: 'Selecciona instrumentos de recolección alineados a los objetivos.', lessons: ['Encuestas y entrevistas', 'Validez y confiabilidad', 'Prueba piloto'] },
    { title: 'Análisis y visualización', status: 'Por iniciar', summary: 'Organiza hallazgos y comunica resultados con claridad.', lessons: ['Preparación de datos', 'Lectura de resultados', 'Tablas y gráficos'] },
  ],
  'Proyecto integrador': [
    { title: 'Planteamiento del proyecto', status: 'Completado', summary: 'Define el problema, los objetivos y el alcance del proyecto.', lessons: ['Contexto del problema', 'Objetivos y alcance', 'Revisión con tutoría'] },
    { title: 'Marco de referencia', status: 'En curso', summary: 'Sustenta la propuesta con antecedentes y conceptos pertinentes.', lessons: ['Búsqueda de antecedentes', 'Organización temática', 'Citas y referencias'] },
    { title: 'Diseño metodológico', status: 'Por iniciar', summary: 'Describe cómo se desarrollará el proyecto y cómo se analizarán los datos.', lessons: ['Enfoque y diseño', 'Participantes e instrumentos', 'Plan de análisis'] },
    { title: 'Entrega y sustentación', status: 'Por iniciar', summary: 'Prepara el documento final y comunica los principales resultados.', lessons: ['Revisión de formato', 'Presentación ejecutiva', 'Preparación de sustentación'] },
  ],
};



function normalizeText(value) {
  return value.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function recommendOwner(tasks, team) {
  const workload = team.map((member) => ({
    ...member,
    count: tasks.filter((task) => task.assignee === member.name&&!['Completada','Cancelada'].includes(task.status)).length,
  }));
  return workload.reduce((leastBusy, member) => member.count < leastBusy.count ? member : leastBusy, workload[0] || {name:'Sin responsable',role:'Sin asignar'});
}

function Icon({ name, className = '' }) {
  const paths = {
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2"/></>,
    grid: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    people: <><circle cx="9" cy="8" r="3.25" /><path d="M3.5 19.5v-1.25a5.5 5.5 0 0 1 11 0v1.25zM16 5.25a3.25 3.25 0 0 1 0 6.25M17.25 14.5a5 5 0 0 1 3.25 4.7v.3" /></>,
    cap: <><path d="m3 9 9-5 9 5-9 5z" /><path d="M7 11.25v4.5c2.8 2.1 7.2 2.1 10 0v-4.5M21 9v6" /></>,
    clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.25 2" /></>,
    chart: <><path d="M5 20V9M12 20V4M19 20v-7M3 20.5h18" /></>,
    search: <><circle cx="8.7" cy="8.7" r="5.6" /><path d="m13 13 4 4" /></>,
    bell: <><path d="M17.5 8.8a6.5 6.5 0 0 0-13 0c0 7-2 7-2 8.5h17c0-1.5-2-1.5-2-8.5ZM9 20h4" /></>,
    help: <><circle cx="11" cy="11" r="8.5" /><path d="M8.8 8.3a2.3 2.3 0 1 1 3.6 1.9c-.9.6-1.4 1-1.4 2.1M11 15.5h.01" /></>,
    plus: <path d="M10 4v12M4 10h12" />,
    download: <><path d="M10 3v9m0 0 3.5-3.5M10 12 6.5 8.5M4 13v3.5h12V13" /></>,
    arrow: <path d="M4 10h12m-5-5 5 5-5 5" />,
    trend: <><path d="m4 15 4-4 3 2 6-7" /><path d="M12.5 6H17v4.5" /></>,
    check: <><circle cx="11" cy="11" r="8" /><path d="m7 11 2.5 2.5L15 8" /></>,
    alert: <><path d="m11 3 8.5 15h-17z" /><path d="M11 8v4.5M11 15.5h.01" /></>,
    document: <><path d="M5 2.5h8l4 4v13H5z" /><path d="M13 2.5v4h4M8 11h6M8 14.5h6" /></>,
  };
  return <svg className={className} viewBox="0 0 22 22" aria-hidden="true">{paths[name]}</svg>;
}

function StatusBadge({ status }) {
  const style = {
    'En curso': 'status-progress',
    'En revisión': 'status-review',
    Aprobado: 'status-approved',
    'Requiere atención': 'status-risk',
  }[status] || 'status-progress';

  return <span className={`status-badge ${style}`}><i />{status}</span>;
}

function LoginScreen({ onLogin, loginError, onClearError }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  function submit(event) {
    event.preventDefault();
    onLogin(email.trim(), password);
  }

  return <main className="login-page">
    <section className="login-story">
      <a className="brand login-brand" href="#inicio"><span className="brand-mark">U</span><span className="brand-copy"><strong>UIDE</strong><span>POSGRADOS</span><small>Powered by ASU</small></span></a>
      <div className="login-story-copy">
        <span className="login-eyebrow">UNIVERSIDAD INTERNACIONAL DEL ECUADOR</span>
        <h1>Tu siguiente<br />gran paso<br /><em>empieza aquí.</em></h1>
        <p>Un espacio para acompañar cada meta, cada entrega y cada logro de tu camino de posgrado.</p>
        <div className="login-story-note"><span>✦</span> Un proceso claro. Un futuro sin límites.</div>
      </div>
      <div className="login-footer">UIDE · POSGRADOS <span>PLATAFORMA DE SEGUIMIENTO</span></div>
    </section>
    <section className="login-access">
      <div className="login-card">
        <div className="login-card-heading"><span className="login-card-kicker">BIENVENIDO A POSGRADOS</span><h2>Inicia sesión</h2><p>Accede a tu espacio de seguimiento académico.</p></div>
        <form className="login-form" onSubmit={submit}>
          <label className="form-field">Correo electrónico<input autoComplete="username" type="email" required value={email} onChange={(event) => { setEmail(event.target.value); onClearError(); }} placeholder="nombre@uide-demo.ec" /></label>
          <label className="form-field">Contraseña<input autoComplete="current-password" type="password" required value={password} onChange={(event) => { setPassword(event.target.value); onClearError(); }} placeholder="Ingresa tu contraseña" /></label>
          {loginError && <p className="login-error" role="alert">{loginError}</p>}
          <button className="button button-primary login-submit" type="submit">Entrar a mi espacio <Icon name="arrow" /></button>
        </form>
        <p className="demo-warning">Usa el correo y la contraseña que te proporcionó coordinación.</p>
      </div>
    </section>
  </main>;
}

function ActivationScreen({invitation,onDone}){
  const [password,setPassword]=useState('');
  const [confirmation,confirm]=useState('');
  const [error,setError]=useState('');
  const [complete,finish]=useState(false);
  const [busy,wait]=useState(false);
  async function submit(event){
    event.preventDefault();
    if(password!==confirmation){setError('Las contraseñas no coinciden.');return}
    wait(true);setError('');
    try{
      await api('public/activate',{token:invitation.token,password});
      finish(true);
    }catch(err){setError(err.status?err.message:'No se pudo conectar al campus. Inténtalo de nuevo.')}
    finally{wait(false)}
  }
  return <main className="login-page"><section className="login-access activation-access"><div className="login-card">
    <div className="login-card-heading"><span className="login-card-kicker">POSGRADOS UIDE</span><h2>{complete?'Cuenta activada':'Activa tu cuenta'}</h2><p>{complete?'Tu contraseña quedó configurada. Ya puedes iniciar sesión.':'Define una contraseña personal para continuar.'}</p></div>
    {!complete?<form className="login-form" onSubmit={submit}>
      <label className="form-field">Nueva contraseña<input name="password" type="password" autoComplete="new-password" minLength="12" maxLength="128" required value={password} onChange={e=>setPassword(e.target.value)}/><small>Mínimo 12 caracteres.</small></label>
      <label className="form-field">Confirmar contraseña<input name="confirmation" type="password" autoComplete="new-password" minLength="12" maxLength="128" required value={confirmation} onChange={e=>confirm(e.target.value)}/></label>
      {error&&<p className="login-error" role="alert">{error}</p>}
      <button className="button button-primary login-submit" disabled={busy}>{busy?'Activando…':'Definir contraseña'}</button>
      <button type="button" className="button button-outline login-submit" onClick={onDone}>Volver al inicio de sesión</button>
    </form>:<button className="button button-primary login-submit" onClick={onDone}>Ir al inicio de sesión</button>}
  </div></section></main>;
}

function StudentCourseCard({ course, onOpen, showGrades=true }) {
  return <article className="student-course-card">
    <div className={`course-cover course-${course.theme}`}><span className="course-code">{course.code}</span>{showGrades&&<span className="course-grade-pill">{course.grade}</span>}<span className="course-cover-mark" aria-hidden="true">✦</span></div>
    <div className="course-card-body">
      <div className="course-name-row"><span className="course-state"><i /> {course.progress === 100 ? 'Completada' : 'En curso'}</span><span className="course-updated">{course.updated}</span></div>
      <h3><button className="course-title-link" onClick={()=>onOpen(course.name)}>{course.name}</button></h3>
      <p className="course-faculty">{course.teachers.join(', ')||'Docente por asignar'}</p>
      <div className="course-progress-line"><span>Avance en entregas</span><strong>{course.progress}%</strong></div>
      <div className="course-progress-track"><i style={{ width: `${course.progress}%` }} /></div>
      <button className="course-grade-link" type="button" onClick={() => onOpen(course.name)}>Ver materia y módulos <Icon name="arrow" /></button>
    </div>
  </article>;
}

function StudentCoursesPage({ studentCourses, assignments, onOpenCourse }) {
  return <div className="page-wrap student-page">
    <div className="student-section-heading course-catalog-heading"><div><span className="section-eyebrow">TU MAESTRÍA</span><h2>Materias</h2><p>Abre una materia para revisar su ruta, materiales, actividades y calificaciones.</p></div><span className="course-count">{studentCourses.length} materias</span></div>
    {!studentCourses.length && <p className="empty-state">Aún no tienes materias activas. Consulta tu matrícula con coordinación.</p>}<div className="student-course-grid">{coursesFor(assignments,studentCourses).map((course) => <StudentCourseCard key={course.id} course={course} onOpen={onOpenCourse} />)}</div>
  </div>;
}

function StudentDashboard({ openCalendar, studentCourses, user, profile, assignments, onAsk, onOpenCourse, onOpenAssignments, onSubmitAssignment }) {
  const [tab,setTab]=useState('Tablero');
  const [showGrades,toggle]=useState(true);
  const notices=studentCourses.filter(c=>c.posts?.some(p=>p.kind==='notice'));
  const averageGrade = mean(assignments);
  const pendingDeliverables = assignments.filter((assignment) => !assignment.closed && !['Entregada', 'Calificada'].includes(assignment.status));
  const nextDeliverable = pendingDeliverables.find(a=>a.daysLeft>=0) || pendingDeliverables[0];

  return <div className="page-wrap student-page">
    <section className="welcome-row student-welcome" id="inicio">
      <div><div className="eyebrow"><span className="eyebrow-line" /> TU ESPACIO DE POSGRADOS · {profile?.program}</div><h1>Hola, {user.name.split(' ')[0]} <span className="wave">✳</span></h1><p className="welcome-subtitle">Un paso a la vez. Aquí puedes ver tus materias, calificaciones y próximas entregas.</p></div>
      <button className="button button-assistant" type="button" onClick={() => onAsk('¿Qué entregas tengo pendientes y para cuándo?')}><span>✦</span> ¿Qué tengo pendiente?</button>
    </section>

    <div className="student-tools quick-path">
      <Tabs options={['Tablero','Cursos','Calendario','Anuncios']} value={tab} change={v=>v==='Calendario'?openCalendar():setTab(v)}/>
      <button className="button button-outline" onClick={onOpenAssignments}>Mis entregas <Icon name="arrow" /></button>
    </div>
    {tab==='Anuncios'&&<section>{!notices.length&&<p>No hay anuncios publicados en tus materias.</p>}{notices.map(c=><article key={c.id}><button className="course-title-link" onClick={()=>onOpenCourse(c.name)}>{c.name} →</button><Notices course={c}/></article>)}</section>}
    {tab==='Tablero'&&<>
    <section className="student-overview" aria-label="Resumen académico">
      <article className="student-overview-card student-progress-card"><span className="student-overview-icon"><Icon name="trend" /></span><span className="student-overview-label">Avance del proceso</span><strong>{profile?.progress ?? 0}<small>%</small></strong><div className="student-progress-track"><i style={{ width: `${profile?.progress ?? 0}%` }} /></div><small>Actividades completadas</small></article>
      <article className="student-overview-card"><span className="student-overview-icon grade-icon"><Icon name="check" /></span><span className="student-overview-label">Promedio actual</span><strong>{averageGrade}</strong><small>Calificaciones registradas</small></article>
      <article className="student-overview-card"><span className="student-overview-icon task-icon"><Icon name="document" /></span><span className="student-overview-label">Entregas por completar</span><strong>{pendingDeliverables.length}</strong><small>Revisa fechas y estados</small></article>
      <article className="student-next-deadline"><span className="next-deadline-kicker">TU PRÓXIMA ENTREGA</span>{nextDeliverable ? <><strong>{nextDeliverable.title}</strong><span>{nextDeliverable.course}</span><div><Icon name="clock" /> Vence {nextDeliverable.due.toLocaleLowerCase('es')}</div><button type="button" onClick={() => onSubmitAssignment(nextDeliverable.id)}>{nextDeliverable.draft ? 'Continuar borrador' : 'Preparar entrega'} <Icon name="arrow" /></button></> : <><strong>¡Todo al día!</strong><span>No tienes entregas pendientes.</span><button type="button" onClick={onOpenAssignments}>Ver historial <Icon name="arrow" /></button></>}</article>
    </section>

    </>}
    {(tab==='Tablero'||tab==='Cursos')&&<section className="student-courses-section" id="materias">
      <div className="student-section-heading"><div><span className="section-eyebrow">TU CURSO PREPARATORIO</span><h2>Materias y calificaciones</h2><p>Consulta tu nota actual y el detalle evaluado en cada módulo.</p></div><label className="grade-choice"><input type="checkbox" checked={showGrades} onChange={e=>toggle(e.target.checked)}/> Mostrar notas · {studentCourses.length} {studentCourses.length===1?'materia':'materias'}</label></div>
      {!studentCourses.length && <p className="empty-state">Aún no tienes materias activas. Consulta tu matrícula con coordinación.</p>}<div className="student-course-grid">{coursesFor(assignments,studentCourses).map((course) => <StudentCourseCard showGrades={showGrades} key={course.id} course={course} onOpen={onOpenCourse} />)}</div>
    </section>}

    {tab==='Tablero'&&<section className="student-deliverables-section" id="entregas">
      <div className="student-section-heading"><div><span className="section-eyebrow">ORGANIZA TU SEMANA</span><h2>Próximas entregas</h2><p>Consulta instrucciones, plazos y estado de cada actividad.</p></div><button className="text-link student-ask-link" type="button" onClick={onOpenAssignments}>Ver todas mis entregas <span>→</span></button></div>
      <div className="deliverable-list">{pendingDeliverables.slice(0, 3).map((deliverable) => <article className="deliverable-card" key={deliverable.id}><span className={`deliverable-date ${deliverable.daysLeft <= 1 ? 'deliverable-urgent' : ''}`}><strong>{deliverable.dueDate.split('-')[2]}</strong><small>{new Date(deliverable.dueDate+'T12:00:00').toLocaleDateString('es-EC',{month:'short'})}</small></span><div className="deliverable-info"><strong>{deliverable.title}</strong><span>{deliverable.course} · Vence {deliverable.due}</span></div><span className={`deliverable-status ${deliverable.status === 'Pendiente' ? 'deliverable-status-pending' : ''}`}>{deliverable.status}</span><button className="deliverable-help" type="button" onClick={() => onSubmitAssignment(deliverable.id)}>Entregar <Icon name="arrow" /></button></article>)}
        {pendingDeliverables.length === 0 && <p className="empty-deadlines">No tienes tareas pendientes. Puedes revisar tu historial de entregas.</p>}
      </div>
    </section>}
    <footer className="student-footer">Tu información es privada · Si tienes dudas sobre una calificación, contacta a tu tutor asignado: <strong>{profile?.tutor || 'Coordinación académica'}</strong>.</footer>
  </div>;
}

function CourseDetailPage({ course, assignments, onBack, onOpenAssignments, onSubmitAssignment, onAsk }) {
  const [section,change]=useState("Inicio");
  const [expandedModule, setExpandedModule] = useState('');
  const modules = modulesFor(course,courseModules);
  const courseAssignments = assignments.filter((assignment) => assignment.subjectId === course.id);

  return <div className="page-wrap student-page course-detail-page">
    <button className="back-link" type="button" onClick={onBack}>← Volver a materias</button>
    <section className="course-detail-hero">
      <div className={`course-detail-cover course-${course.theme}`}><span>{course.code}</span><strong>{course.name}</strong><small>{course.progress}% del curso completado</small><div className="course-progress-track"><i style={{ width: `${course.progress}%` }} /></div></div>
      <div className="course-detail-overview"><span className="section-eyebrow">RESUMEN DE LA MATERIA</span><h1>{course.name}</h1><p>{course.description || 'Consulta tus actividades y calificaciones.'}</p><p>Profesores · {course.teachers.join(', ')||'Por asignar'}</p><div className="course-detail-stats"><span><strong>{course.grade}</strong> nota actual</span><span><strong>{modules.length}</strong> módulos</span><span><strong>{courseAssignments.length}</strong> actividades</span></div><div className="course-detail-actions"><button className="button button-primary" type="button" onClick={onOpenAssignments}>Ver entregas <Icon name="arrow" /></button><button className="button button-outline" type="button" onClick={() => onAsk(`¿Qué debo hacer en ${course.name}?`)}>Consultar asistente</button></div></div>
    </section>
    <Tabs options={['Inicio','Módulos','Tareas','Calificaciones','Anuncios']} value={section} change={change}/>
    {(section==='Inicio'||section==='Anuncios')&&<Notices course={course} empty/>}
    {section==='Módulos'&&!modules.length&&<p>Aún no hay módulos publicados.</p>}
    {(section==="Inicio"||section==="Módulos")&&modules.length>0 && <section className="course-module-section">
      <div className="student-section-heading"><div><span className="section-eyebrow">RUTA DE APRENDIZAJE</span><h2>Módulos de la materia</h2><p>Avanza en orden; cada módulo incluye objetivos y temas de estudio.</p></div><span className="course-count">{modules.filter((module) => module.status === 'Completado').length} de {modules.length} completados</span></div>
      <div className="module-list">{modules.map((module, index) => <article className={`module-card ${module.status === 'En curso' ? 'module-current' : ''}`} key={module.id ?? module.title}>
        <button className="module-card-toggle" type="button" aria-expanded={expandedModule === (module.id ?? module.title)} onClick={() => setExpandedModule((current) => current === (module.id ?? module.title) ? '' : (module.id ?? module.title))}>
          <span className={`module-number module-${module.status === 'Completado' ? 'done' : module.status === 'En curso' ? 'active' : 'locked'}`}>{module.status === 'Completado' ? '✓' : String(index + 1).padStart(2, '0')}</span>
          <span className="module-copy"><strong>{module.title}</strong><small>{module.summary}</small></span><span className={`module-status module-status-${normalizeText(module.status).replaceAll(' ', '-')}`}>{module.status}</span><span className="module-chevron">{expandedModule === (module.id ?? module.title) ? '−' : '+'}</span>
        </button>
        {expandedModule === (module.id ?? module.title) && <div className="module-content"><h3>Contenidos de aprendizaje</h3><ul>{module.lessons.map((lesson) => <li key={lesson}><span>✓</span>{lesson}</li>)}</ul>{module.author && <p>Publicado por {module.author}</p>}</div>}
      </article>)}</div>
    </section>}
    {section==="Calificaciones"&&<section className="course-gradebook-panel panel">
      <div className="panel-heading"><div><span className="section-eyebrow">EVALUACIÓN</span><h2>Libro de calificaciones</h2><p>Notas registradas en las actividades del módulo.</p></div><strong className="course-grade-total">{course.grade}</strong></div>
      <div className="course-grade-details">{course.grades.map((grade) => <div key={grade.id}><span>{grade.name}{grade.feedback&&<small className="course-faculty">{grade.feedback}</small>}</span><strong>{grade.grade}%</strong></div>)}</div>
    </section>}
    {(section==="Inicio"||section==="Tareas")&&<section className="course-assignment-section">
      <div className="student-section-heading"><div><span className="section-eyebrow">ACTIVIDADES</span><h2>Entregas de esta materia</h2></div><button className="text-link student-ask-link" type="button" onClick={onOpenAssignments}>Ver historial completo →</button></div>
      <div className="deliverable-list">{courseAssignments.map((assignment) => <article className="deliverable-card" key={assignment.id}><span className={`deliverable-date ${assignment.daysLeft <= 1 ? 'deliverable-urgent' : ''}`}><strong>{assignment.dueDate.split('-')[2]}</strong><small>{new Date(assignment.dueDate+'T12:00:00').toLocaleDateString('es-EC',{month:'short'})}</small></span><div className="deliverable-info"><strong>{assignment.title}</strong><span>Vence {assignment.due} · {assignment.instructor}</span></div><AssignmentStatus status={assignment.status} />{!assignment.closed && !['Entregada', 'Calificada'].includes(assignment.status) && <button className="deliverable-help" type="button" onClick={() => onSubmitAssignment(assignment.id)}>Entregar <Icon name="arrow" /></button>}</article>)}
        {courseAssignments.length === 0 && <p className="empty-deadlines">No hay actividades registradas para esta materia.</p>}
      </div>
    </section>}
  </div>;
}

function AssignmentStatus({ status }) {
  const className = status === 'Calificada' ? 'assignment-status-graded' : status === 'Entregada' ? 'assignment-status-submitted' : status === 'En progreso' ? 'assignment-status-progress' : 'assignment-status-pending';
  return <span className={`assignment-status ${className}`}><i />{status}</span>;
}

function AssignmentsPage({ assignments, isStudent, canCreate, onCreate, onSubmit, onGrade, onOpenCourse }) {
  const [filter, setFilter] = useState('Todas');
  const [search, find] = useState('');
  const [expandedId, setExpandedId] = useState('');
  const filteredAssignments = assignments.filter((assignment) => {
    if (!normalizeText([assignment.title, assignment.course, assignment.program, assignment.recipient].join(' ')).includes(normalizeText(search))) return false;
    if (filter === 'Por calificar') return assignment.status === 'Entregada';
    if (filter === 'Calificadas') return assignment.status === 'Calificada';
    if (filter === 'Pendientes') return !assignment.closed && !['Entregada', 'Calificada'].includes(assignment.status);
    if (filter === 'Entregadas') return ['Entregada', 'Calificada'].includes(assignment.status);
    return true;
  }).sort((first, second) => first.dueDate.localeCompare(second.dueDate));
  const submittedCount = assignments.filter((assignment) => ['Entregada', 'Calificada'].includes(assignment.status)).length;
  const pendingCount = assignments.filter(a=>!a.closed && (!a.submittedAt||a.decision==='Rechazada')).length;

  return <div className="page-wrap assignments-page">
    <section className="welcome-row assignments-welcome"><div><div className="eyebrow"><span className="eyebrow-line" /> ESPACIO ACADÉMICO · ACTIVIDADES</div><h1>{isStudent ? 'Mis tareas y entregas' : 'Actividades académicas'}</h1><p className="welcome-subtitle">{isStudent ? 'Organiza tus plazos, entrega actividades y consulta la retroalimentación.' : 'Crea actividades, revisa entregas y acompaña el avance de tu grupo.'}</p></div>{canCreate && <button className="button button-primary" type="button" onClick={onCreate}><Icon name="plus" />Crear actividad</button>}</section>
    <section className="assignment-summary-grid">
      <article><span>Actividades</span><strong>{assignments.length}</strong><small>En tu lista</small></article>
      <article><span>Pendientes</span><strong>{pendingCount}</strong><small>Sin enviar</small></article>
      <article><span>Entregadas</span><strong>{submittedCount}</strong><small>{isStudent ? 'Enviadas por ti' : 'Enviadas por estudiantes'}</small></article>
      {isStudent ? <article><span>Calificadas</span><strong>{assignments.filter(a => a.status === "Calificada").length}</strong><small>Con comentarios</small></article> : <article><span>Por calificar</span><strong>{assignments.filter((assignment) => assignment.status === 'Entregada').length}</strong><small>Requieren revisión</small></article>}
    </section>
    <section className="panel assignments-panel">
      <div className="panel-heading assignments-heading"><div><h2>{isStudent ? 'Tu lista de actividades' : 'Actividades del programa'}</h2><p>{isStudent ? 'Fechas, requisitos y estado de tus entregas.' : `Vista de trabajo · ${assignments.length} actividades`}</p></div><span className="course-count">{filteredAssignments.length} {filteredAssignments.length === 1 ? "visible" : "visibles"}</span></div>
      <label className="work-search"><Icon name="search" /><input type="search" value={search} onChange={e => find(e.target.value)} aria-label="Buscar actividades" placeholder={isStudent ? 'Buscar por tarea o materia' : 'Buscar por tarea, materia o estudiante'} /></label>
      <div className="assignment-filters" role="group" aria-label="Filtrar actividades">{['Todas', 'Pendientes', 'Entregadas', ...(!isStudent ? ['Por calificar'] : []), 'Calificadas'].map((option) => <button className={filter === option ? 'assignment-filter-active' : ''} type="button" key={option} onClick={() => setFilter(option)}>{option}<span>{option === 'Todas' ? assignments.length : option === 'Pendientes' ? pendingCount : option === 'Entregadas' ? submittedCount : assignments.filter(a => a.status === (option === 'Calificadas' ? 'Calificada' : 'Entregada')).length}</span></button>)}</div>
      <div className="assignment-list">{filteredAssignments.map((assignment) => <article className="assignment-row" key={assignment.id}>
        <span className={`assignment-date ${assignment.daysLeft <= 1 && assignment.daysLeft >= 0 ? 'assignment-date-urgent' : ''}`}><strong>{assignment.dueDate.split('-')[2]}</strong><small>{new Date(assignment.dueDate + 'T12:00:00').toLocaleDateString('es-EC',{month:'short'}).toUpperCase()}</small></span>
        <div className="assignment-main"><div className="assignment-title-line"><h3>{assignment.title}</h3><AssignmentStatus status={assignment.status} /></div><p>{assignment.kind||"Actividad"} · Peso {assignment.weight||1} · {assignment.course}{assignment.program && " · "+assignment.program} · {assignment.daysLeft < 0 ? 'Venció' : 'Vence'} {assignment.due}</p>{!isStudent && <small className="assignment-recipient">Estudiante: {assignment.recipient === '__all__' ? 'Toda la cohorte' : assignment.recipient} · Docente: {assignment.instructor || assignment.createdBy}</small>}
          {expandedId === assignment.id && <div className="submission-detail"><p><strong>Consigna del docente</strong></p><p>{assignment.instructions}</p><Attachment item={assignment.material || {}} />
          {assignment.submittedAt && <p><strong>Trabajo entregado</strong></p>}{assignment.submissionText && <p className="answer">{assignment.submissionText}</p>}<Attachment item={assignment} />{assignment.submittedAt && <p><strong>Entregada:</strong> {assignment.submittedAt}{assignment.fileName && ` · ${assignment.fileName}`}</p>}{assignment.grade != null && <p><strong>Calificación:</strong> {assignment.grade}% · {assignment.feedback}</p>}
          {assignment.decision && <p>{assignment.decision} · {assignment.gradedBy} · {new Date(assignment.reviewedAt).toLocaleString('es-EC')}</p>}
          {!!assignment.versions?.length&&<details><summary>Intentos anteriores ({assignment.versions.length})</summary>{assignment.versions.map((version,index)=><article key={index}><strong>Intento {index+1} · {version.decision} · {version.grade}/100</strong><p>{version.submittedAt} · {version.gradedBy}</p>{version.submissionText&&<p className="answer">{version.submissionText}</p>}<Attachment item={{file:version.file,fileName:version.fileName}}/><p>{version.feedback}</p></article>)}</details>}
          {!!assignment.reviews?.length&&<details><summary>Historial de evaluación ({assignment.reviews.length})</summary>{assignment.reviews.map((review,index)=><p key={index}>{review.decision} · {review.grade}/100 · {review.gradedBy} · {new Date(review.reviewedAt).toLocaleString('es-EC')} · {review.feedback}</p>)}</details>}
          </div>}
        </div>
        <button className="assignment-course-link" type="button" aria-expanded={expandedId === assignment.id} onClick={() => setExpandedId(expandedId === assignment.id ? '' : assignment.id)}>{expandedId === assignment.id ? 'Cerrar detalles' : 'Ver detalles'}</button>
        {isStudent
          ? ['Entregada', 'Calificada'].includes(assignment.status)
            ? assignment.closed ? <span className="assignment-readonly">Historial</span> : <button className="button button-outline assignment-action" type="button" onClick={() => onOpenCourse(assignment.course)}>Ver materia</button>
            : assignment.closed || assignment.daysLeft < 0 ? <span className="assignment-readonly">Plazo cerrado</span> : <button className="button button-primary assignment-action" type="button" onClick={() => onSubmit(assignment.id)}>{assignment.draft ? 'Continuar borrador' : assignment.decision==='Rechazada'?'Corregir entrega':'Entregar tarea'}</button>
          : assignment.status === 'Entregada'
            ? <button className="button button-primary assignment-action" type="button" onClick={() => onGrade(assignment.id)}>Revisar y calificar</button>
            : assignment.status === 'Calificada'
              ? <span className="assignment-grade-label">{assignment.decision} · {assignment.grade}%</span>
              : <span className="assignment-readonly">En espera de entrega</span>}
      </article>)}
        {filteredAssignments.length === 0 && <div className="empty-state">No hay actividades en esta categoría todavía.</div>}
      </div>
      <p className="demo-data-note">Las entregas cierran a las 23:59, hora de Ecuador continental.</p>
    </section>
  </div>;
}

function CreateAssignmentModal({ initialDate, initialCourse, calls,courses, recipients:people, onCancel, onSubmit }) {
  const [choice,choose]=useState(initialCourse || '');
  const current=courses.find(c=>c.label===choice);
  const [callId,assignCall]=useState('0');
  const recipients=people.filter(p=>current?.recipients.includes(p.name)&&(p.callId||0)===+callId);
  const [file, attach] = useState(null);
  const [error, warn] = useState('');
  const [preview, show] = useState(null);
  const [criteria,setCriteria]=useState([]);
  const rubricWeight=criteria.reduce((sum,row)=>sum+(Number(row.weight)||0),0);
  const minimumDate = campusDay();
  const defaultDate = initialDate || shift(minimumDate,5);
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="modal assignment-modal" role="dialog" aria-modal="true" aria-labelledby="assignment-dialog-title">
      <form onSubmit={event => {
        event.preventDefault();
        if (error) return;
        if (preview) return onSubmit(event, file);
        const data = Object.fromEntries(new FormData(event.currentTarget));
        if (!data.title.trim() || !data.instructions.trim()) return warn('Escribe un título y las instrucciones.');
        const rubric=criteria.map(row=>({name:row.name.trim(),weight:Number(row.weight)}));
        if(rubric.length&&(!rubric.every(row=>row.name&&Number.isInteger(row.weight)&&row.weight>=1&&row.weight<=100)
          ||new Set(rubric.map(row=>row.name.toLocaleLowerCase())).size!==rubric.length||rubricWeight!==100))
          return warn('Completa criterios únicos y distribuye exactamente el 100% del peso.');
        data.rubric=JSON.stringify(rubric);
        show(data);
      }} onInput={() => { if (error) warn(''); }}>
        <div className="modal-heading"><div><span className="modal-eyebrow">DISEÑO DE ACTIVIDAD</span><h2 id="assignment-dialog-title">{preview ? "Revisar actividad" : "Crear actividad"}</h2><p>{preview ? "2 de 2 · Confirma los datos antes de publicar." : "1 de 2 · Elige quién recibirá la tarea y qué debe entregar."}</p></div><button className="modal-close" type="button" onClick={onCancel} aria-label="Cerrar">×</button></div>
        <input type="hidden" name="rubric" value={JSON.stringify(criteria.map(row=>({name:row.name.trim(),weight:Number(row.weight)})))}/>
        <div hidden={!!preview}><label className="form-field">Nombre de la actividad<input name="title" required maxLength="100" placeholder="Ej. Avance del marco teórico" /></label>
        <label className="form-field">Materia<select name="course" required value={choice} onChange={e=>{choose(e.target.value);assignCall("0")}}><option value="" disabled>Selecciona una materia</option>{courses.map((course) => <option key={course.id} value={course.label}>{course.label}</option>)}</select></label>
        <label className="form-field">Convocatoria<select name="callId" value={callId} onChange={e=>assignCall(e.target.value)}><option value="0">Grupo sin convocatoria</option>{calls.filter(c=>c.subjects.some(s=>s.subject===current?.id)).map(c=><option value={c.id} key={c.id}>{c.title} · {c.start} a {c.end}</option>)}</select></label>
        <div className="duo"><label className="form-field">Tipo<select name="kind"><option>Actividad</option><option>Proyecto</option></select></label><label className="form-field">Peso relativo (1–100)<input type="number" name="weight" min="1" max="100" defaultValue="1" required/></label></div>
        {!courses.length && <p role="alert">No tienes materias activas. Solicita una asignación al administrador.</p>}
        {choice && !recipients.length && <p role="alert">No hay estudiantes activos matriculados en esta materia.</p>}
        <label className="form-field">Asignar a<select name="recipient" key={choice+callId} disabled={!choice} required defaultValue="__all__"><option value="__all__">Toda la materia ({recipients.length} personas)</option>{recipients.map((recipient) => <option key={recipient.name} value={recipient.name}>{recipient.name}</option>)}</select></label>
        <label className="form-field">Fecha límite<input name="dueDate" type="date" min={minimumDate} defaultValue={defaultDate} required /></label>
        <label className="form-field">Instrucciones<textarea name="instructions" required maxLength="1000" rows="4" placeholder="Describe qué debe hacer el estudiante, el formato y los criterios de entrega." /></label>
        <fieldset className="rubric-editor"><legend>Rúbrica de evaluación · opcional</legend>
          <p>Define criterios y pesos antes de publicar. La suma debe ser 100%.</p>
          {criteria.map((row,index)=><div className="rubric-row" key={index}>
            <label className="form-field">Criterio<input value={row.name} maxLength="100" onChange={e=>setCriteria(items=>items.map((item,i)=>i===index?{...item,name:e.target.value}:item))} placeholder="Ej. Calidad de fuentes"/></label>
            <label className="form-field">Peso (%)<input type="number" min="1" max="100" value={row.weight} onChange={e=>setCriteria(items=>items.map((item,i)=>i===index?{...item,weight:e.target.value}:item))}/></label>
            <button type="button" className="button button-outline" aria-label="Quitar criterio" onClick={()=>setCriteria(items=>items.filter((_,i)=>i!==index))}>Quitar</button>
          </div>)}
          <div className="rubric-footer"><span>Peso asignado: {rubricWeight}%</span><button type="button" className="button button-outline" disabled={criteria.length>=8} onClick={()=>setCriteria(items=>[...items,{name:'',weight:''}])}>Añadir criterio</button></div>
        </fieldset>
        <FileField file={file} onChange={attach} onError={warn} />
        {error && <p role="alert">{error}</p>}</div>
        {preview && <div className="submission-instructions">
          <strong>{preview.title}</strong><p>{preview.kind} · Peso {preview.weight}</p><p>{preview.course} · {preview.dueDate}</p>
          <p>Para {preview.recipient === '__all__' ? recipients.map(p => p.name).join(', ') : preview.recipient}</p>
          <p>{preview.instructions}</p>{criteria.length>0&&<div><strong>Rúbrica</strong>{criteria.map((row,index)=><p key={index}>{row.name} · {row.weight}%</p>)}</div>}<Attachment item={{file}} /></div>}
        <p className="demo-data-note">Cada estudiante tendrá su propia entrega.</p>
        <div className="modal-actions"><button className="button button-quiet" type="button" onClick={preview ? () => show(null) : onCancel}>{preview ? 'Editar' : 'Cancelar'}</button><button className="button button-primary" disabled={!!error || !recipients.length} type="submit">{preview ? 'Publicar actividad' : 'Revisar actividad'}</button></div>
      </form>
    </section>
  </div>;
}

function EvaluationModal({ assignment, onCancel, onSubmit }) {
  const [scores,setScores]=useState(()=>assignment.rubric?.map(()=> '')||[]);
  const estimate=(assignment.rubric||[]).reduce((sum,row,index)=>sum+(Number(scores[index])||0)*row.weight,0)/100;
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
    <section className="modal assignment-modal" role="dialog" aria-modal="true" aria-labelledby="evaluation-dialog-title">
      <form onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSubmit(assignment.id, Number(data.get('grade')), String(data.get('feedback') || '').trim(),data.get('decision'),(assignment.rubric||[]).map((criterion,index)=>({...criterion,score:Number(data.get('criterion'+index))}))); }}>
        <div className="modal-heading"><div><span className="modal-eyebrow">REVISIÓN DOCENTE</span><h2 id="evaluation-dialog-title">Calificar actividad</h2><p>{assignment.title} · {assignment.recipient}</p></div><button className="modal-close" type="button" onClick={onCancel} aria-label="Cerrar">×</button></div>
        <div className="submission-instructions"><strong>Entrega del estudiante</strong><p>{assignment.submissionText || assignment.fileName || 'El estudiante confirmó la entrega sin adjuntar texto.'}</p><Attachment item={assignment} /></div>
        {!!assignment.versions?.length&&<details><summary>Intentos anteriores ({assignment.versions.length})</summary>{assignment.versions.map((version,index)=><article key={index}><strong>Intento {index+1} · {version.decision} · {version.grade}/100</strong><p>{version.submissionText}</p><Attachment item={{file:version.file,fileName:version.fileName}}/><p>{version.feedback}</p></article>)}</details>}
        {!!assignment.rubric?.length?<>
          <fieldset className="rubric-grade"><legend>Calificación por criterio</legend>{assignment.rubric.map((criterion,index)=><label className="form-field" key={criterion.name}>{criterion.name} · {criterion.weight}%<input name={'criterion'+index} type="number" min="0" max="100" step="1" required value={scores[index]} onChange={e=>setScores(items=>items.map((score,i)=>i===index?e.target.value:score))}/></label>)}
          <p>Nota ponderada preliminar: {Number.isFinite(estimate)?estimate.toFixed(1):'0.0'}/100</p></fieldset>
        </>:<label className="form-field">Calificación sobre 100<input name="grade" type="number" min="0" max="100" step="1" placeholder="0 a 100" required /></label>}
        <label className="form-field">Decisión sobre la evidencia<select name="decision"><option>Aprobada</option><option>Rechazada</option></select></label>
        <label className="form-field">Retroalimentación<textarea name="feedback" rows="4" maxLength="1000" required placeholder="Escribe observaciones útiles para el estudiante." /></label>
        {!!assignment.reviews?.length&&<details><summary>Evaluaciones anteriores ({assignment.reviews.length})</summary>{assignment.reviews.map((review,index)=><p key={index}>{review.decision} · {review.grade}/100 · {review.gradedBy} · {review.feedback}</p>)}</details>}
        <div className="modal-actions"><button className="button button-quiet" type="button" onClick={onCancel}>Cancelar</button><button className="button button-primary" type="submit">Guardar calificación</button></div>
      </form>
    </section>
  </div>;
}

function App() {
  const [state, setState] = useState(null);
  const [invitation,setInvitation]=useState(()=>{
    const params=new URLSearchParams(window.location.search);
    const token=params.get('activation');
    return token?{token,email:params.get('email')||''}:null;
  });
  const [loginError, setLoginError] = useState('');
  const [offline, setOffline] = useState(false);
  const version = useRef(0);
  async function refresh() {
    const number = ++version.current;
    try {
      const result = await api('state');
      if(number === version.current) { setState(result); setOffline(false); }
    } catch(error) {
      if(number !== version.current) return;
      if(error.status === 401) { setState(null); setOffline(false); }
      else setOffline(true);
    }
  }
  useEffect(()=>{
    refresh();
    const timer = setInterval(()=>{ if(!document.hidden) refresh(); },10000);
    window.addEventListener('focus',refresh);
    return ()=>{clearInterval(timer); window.removeEventListener('focus',refresh);};
  },[]);
  async function login(email,password) {
    try { await api('login',{email,password}); setLoginError(''); await refresh(); }
    catch(error) { setLoginError(error.status ? error.message : 'No se pudo conectar con el servidor.'); }
  }
  async function logout() {
    try { await api('logout',{}); }
    catch(error) { if(error.status!==401) return alert('No se pudo cerrar la sesión. Revisa tu conexión.'); }
    version.current++;
    setState(null);
    history.replaceState(null,'','#inicio');
  }
  if(!state) return invitation
    ?<ActivationScreen invitation={invitation} onDone={()=>{setInvitation(null);history.replaceState(null,'',window.location.pathname)}}/>
    :<LoginScreen onLogin={login} loginError={offline ? 'Servidor no disponible.' : loginError} onClearError={()=>setLoginError('')} />;
  return <Campus key={state.user.email} state={state} refresh={refresh} offline={offline} logout={logout} />;
}

function initialScreen(role){
  if(role!=='Postulante'){
    if(window.location.hash==='#seguimiento') return 'tracking';
    if(window.location.hash==='#informes') return 'reports';
    if(window.location.hash==='#usuarios'&&['Administrador','Coordinadora'].includes(role)) return 'users';
  }
  return {'#calendario':'calendar','#estudiantes':'students'}[window.location.hash];
}

function Campus({state, refresh, offline, logout}) {
  const {user:currentUser, applicants, tasks, deliverables, team} = state;
  const [selected,select]=useState("");
  const [passwordOpen, showPassword] = useState(false);
  const busy = useRef(false);
  async function save(path, body) {
    if(busy.current) return false;
    busy.current = true;
    try { await api(path,body); await refresh(); return true; }
    catch(error) {
      alert(error.status ? error.message : 'No se pudo verificar el guardado. Revisa tu conexión.');
      if(error.status===401 || error.status===409) await refresh();
      return false;
    } finally { busy.current=false; }
  }
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos los estados');
  const [enrollment,setEnrollment]=useState(null);
  const [boardKey,resetBoard]=useState(0);
  const [isCreateAssignmentOpen, setIsCreateAssignmentOpen] = useState(false);
  const [submissionAssignmentId, setSubmissionAssignmentId] = useState('');
  const [evaluationAssignmentId, setEvaluationAssignmentId] = useState('');
  const [activeView, setActiveView] = useState(()=>initialScreen(currentUser.role)||'dashboard');
  const [selectedCourseName, setSelectedCourseName] = useState('');
  const [activeNavigation, setActiveNavigation] = useState(({tracking:"Seguimiento",reports:"Informes",users:"Usuarios"})[activeView] || (activeView==='calendar'?'Calendario':activeView==='students'?'Estudiantes':currentUser.role==='Postulante' ? 'Mi tablero' : 'Resumen'));
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [toast, setToast] = useState('');
  const messageListRef = useRef(null);

  const isTutor = currentUser?.role === 'Tutor';
  const isStudent = currentUser?.role === 'Postulante';
  const canManage = currentUser?.role === 'Administrador' || currentUser?.role === 'Coordinadora';
  const visibleApplicants=isStudent?applicants.filter(p=>p.email===currentUser.email):applicants;
  const programs=state.programs.filter(p=>p.active);
  const studentCourses=state.courses.filter(c=>c.active&&c.degreeActive);
  const visibleTasks = isTutor
    ? tasks.filter((task) => task.assignee === currentUser.name)
    : isStudent
      ? []
      : tasks;
  const scopedItems = isStudent
    ? deliverables.filter((assignment) => assignment.recipient === currentUser.name || assignment.recipient === '__all__')
    : isTutor
      ? deliverables.filter((assignment) => assignment.recipient === '__all__' || visibleApplicants.some((person) => person.name === assignment.recipient))
      : deliverables;
  const today = new Date(campusDay()+'T00:00:00');
  const visibleDeliverables = scopedItems.map(item => {
    const date = new Date(item.dueDate + 'T00:00:00');
    const daysLeft = Math.round((date - today) / 86400000);
    const prefix = daysLeft === 0 ? 'Hoy · ' : daysLeft === 1 ? 'Mañana · ' : '';
    const due = prefix + date.toLocaleDateString('es-EC', {day:'numeric', month:'short', year:'numeric'});
    return {...item, due, daysLeft};
  }).sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const recipients=visibleApplicants.filter(p=>p.active);
  const overviewPrograms=programs.filter(p=>currentUser.role!=='Coordinadora'||currentUser.areas.includes(p.name)).map(p=>{
    const members=recipients.filter(person=>person.program===p.name);
    return {...p,count:members.length,progress:members.length?Math.round(members.reduce((n,person)=>n+person.progress,0)/members.length):0};
  });
  const filteredApplicants = visibleApplicants.filter((person) => {
    const matchesQuery = `${person.name} ${person.program} ${person.email}`.toLocaleLowerCase('es').includes(query.toLocaleLowerCase('es'));
    const matchesStatus = statusFilter === 'Todos los estados' || person.status === statusFilter;
    return matchesQuery && matchesStatus;
  });
  const pendingTasks = visibleTasks.filter((task) => !['Completada','Cancelada'].includes(task.status)).sort((first, second) => first.daysLeft - second.daysLeft);
  const nextTask = pendingTasks[0];
  const studentProfile = isStudent ? visibleApplicants[0] : null;
  const roleNavigation = isStudent
    ? [{ label: 'Mi tablero', icon: 'grid', href: '#inicio', view: 'dashboard' }, { label: 'Materias', icon: 'cap', href: '#materias', view: 'courses' }, { label: 'Entregas', icon: 'clock', href: '#entregas', view: 'assignments' }, {label:'Estudiantes',icon:'people',href:'#estudiantes',view:'students'}]
    : isTutor
    ? [{ label: 'Resumen', icon: 'grid', href: '#inicio', view: 'dashboard' }, { label:'Mis materias', icon:'document', href:'#mis-cursos', view:'dashboard' }, { label: 'Estudiantes', icon: 'people', href: '#estudiantes', view: 'students', count: String(visibleApplicants.length) }, { label: 'Seguimiento', icon: 'clock', href: '#seguimiento', view: 'tracking' }, { label: 'Actividades', icon: 'document', href: '#actividades', view: 'assignments' }, {label:'Informes',icon:'chart',href:'#informes',view:'reports'}]
    : [{ label: 'Resumen', icon: 'grid', href: '#inicio', view: 'dashboard' }, {label:'Materias',icon:'document',href:'#mis-cursos',view:'dashboard'}, { label: 'Estudiantes', icon: 'people', href: '#estudiantes', view: 'students', count: String(visibleApplicants.length) }, canManage ? {label:'Maestrías',icon:'cap',href:'#maestrias',view:'catalog'} : { label: 'Programas', icon: 'cap', href: '#programas', view: 'dashboard' }, { label: 'Seguimiento', icon: 'clock', href: '#seguimiento', view: 'tracking', dot: true }, { label: 'Actividades', icon: 'document', href: '#actividades', view: 'assignments' }, { label: 'Informes', icon: 'chart', href: '#informes', view: 'reports' }, {label:currentUser.role==='Administrador'?'Usuarios':'Profesores',icon:'people',href:'#usuarios',view:'users'}];
  const calendarLink={label:'Calendario',href:'#calendario',view:'calendar',icon:'calendar'};
  const navigationItems=[...roleNavigation.slice(0,2),calendarLink,...roleNavigation.slice(2)];
  function viewLabel(view){
    const target=view==='course'?'courses':view;
    return navigationItems.find(item=>item.view===target)?.label || navigationItems[0].label;
  }
  const tutorAverage = visibleApplicants.length
    ? Math.round(visibleApplicants.reduce((sum, person) => sum + person.progress, 0) / visibleApplicants.length)
    : 0;
  const activeCount = recipients.length;
  const averageProgress = tutorAverage;
  const attentionCount = visibleApplicants.filter((person) => person.status === 'Requiere atención').length;
  const approvedCount = visibleApplicants.filter((person) => person.status === 'Aprobado').length;
  const contextualSuggestions = isStudent
    ? ['¿Cuál es mi promedio?', '¿Qué debo entregar?', '¿Cómo subo una tarea?', '¿Quién es mi tutor?']
    : ['¿Cuántos estudiantes existen?', '¿Qué tengo por calificar?', isTutor?'¿Cómo publico una actividad?':currentUser.role==='Administrador'?'¿Cómo creo un usuario?':'¿Cuáles son mis maestrías?', '¿Qué seguimientos tengo pendientes?'];
  const selectedCourse = coursesFor(visibleDeliverables,studentCourses).find((course) => course.name === selectedCourseName);
  const assignmentForSubmission = visibleDeliverables.find((assignment) => assignment.id === submissionAssignmentId);
  const assignmentForEvaluation = deliverables.find((assignment) => assignment.id === evaluationAssignmentId);
  const nextStudentAssignment = visibleDeliverables.find((assignment) => assignment.daysLeft>=0 && !assignment.closed && !['Entregada', 'Calificada'].includes(assignment.status));
  const assistantWelcomeActions = isStudent
    ? [
      ...(nextStudentAssignment ? [{ label: 'Entregar próxima actividad', type: 'submit-assignment', assignmentId: nextStudentAssignment.id }] : []),
      { label: 'Ver mis entregas', type: 'open-assignments' },
    ]
    : [
      { label: isTutor ? 'Ver mis seguimientos' : 'Revisar seguimientos', type: 'open-followups' },
      ...(visibleDeliverables.some((assignment) => assignment.status === 'Entregada')
        ? [{ label: 'Revisar entregas recibidas', type: 'open-assignments' }]
        : []),
    ];

  function navigateToView(view, courseName = '') {
    if(activeView==='students'){setQuery('');setStatusFilter('Todos los estados')}
    setActiveView(view);
    setSelectedCourseName(courseName);
    setActiveNavigation(viewLabel(view));
    const hash = view==='course' ? '#materia/'+encodeURIComponent(courseName)
      : navigationItems.find(item=>item.view===view)?.href || '#inicio';
    if (window.location.hash !== hash) window.history.pushState({ screen: view, courseName }, '', hash);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleNavigationClick(event, item) {
    if(item.view==="students")return openStudents(event);
    if(!isStudent) resetBoard(k=>k+1);
    setActiveNavigation(item.label);
    if (item.view !== 'dashboard') {
      event.preventDefault();
      navigateToView(item.view);
      setActiveNavigation(item.label);
      return;
    }
    if (item.view === 'dashboard' && activeView !== 'dashboard') {
      event.preventDefault();
      navigateToView('dashboard');
      setActiveNavigation(item.label);
      if (item.href !== '#inicio') window.setTimeout(() => document.querySelector(item.href)?.scrollIntoView({ behavior: 'smooth' }), 0);
    }
  }

  useEffect(() => {
    function restoreView(event) {
      const screen = initialScreen(currentUser.role) || event.state?.screen || 'dashboard';
      setActiveView(screen);
      setSelectedCourseName(event.state?.courseName || '');
      setActiveNavigation(viewLabel(screen));
    }
    window.addEventListener('popstate', restoreView);
    return () => window.removeEventListener('popstate', restoreView);
  }, [isStudent]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (isChatOpen && messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [isChatOpen, messages]);

  const [thinking,think]=useState(false);
  const request=useRef(null);
  useEffect(()=>()=>request.current?.abort(),[]);
  function clearChat(){
    request.current?.abort();
    request.current=null;
    think(false);
    setMessages([]);
    setChatInput('');
  }
  async function sendMessage(text = chatInput) {
    const question=text.trim();
    if(!question||request.current)return;
    const controller=new AbortController();
    request.current=controller;
    think(true);
    setChatInput('');
    setMessages(current=>[...current,{from:'user',text:question}]);
    try {
      const history=messages.slice(-4).map(({from,text})=>({from,text:text.slice(0,400)}));
      const reply=await api('henry',{question,history},controller.signal);
      if(!controller.signal.aborted)setMessages(current=>[...current,{from:'assistant',...reply}]);
    } catch(err) {
      if(controller.signal.aborted)return;
      if(err.status===401) await refresh();
      else setMessages(current=>[...current,{from:'assistant',text:err.status?err.message:'No pude conectar con el campus. Inténtalo de nuevo.'}]);
    } finally {
      if(request.current===controller){request.current=null;think(false);}
    }
  }

  async function assignTask(id,assignee) {
    if(await save('tasks',{action:'assign',id,assignee})) setToast('Responsable actualizado.');
  }

  async function createFollowUp(task) {
    if(await save('tasks',{action:'create',...task})){
      setToast('Acción de seguimiento creada.');
      return true;
    }
    return false;
  }

  async function updateFollowUp(id,status) {
    if(await save('tasks',{action:'status',id,status}))setToast(status==='Completada'?'Acción completada.':'Estado actualizado.');
  }

  function askAssistant(prompt) {
    setIsChatOpen(true);
    sendMessage(prompt);
  }

  function handleAssistantAction(action) {
    setIsChatOpen(false);
    if(['users','catalog'].includes(action.type) && currentUser.role==='Administrador') navigateToView(action.type);
    else if(action.type==='people'&&!isStudent){
      navigateToView('dashboard');
      setQuery('');
      setStatusFilter('Todos los estados');
      window.setTimeout(()=>document.getElementById('postulantes')?.scrollIntoView({behavior:'smooth'}),0);
    } else if (action.type === 'submit-assignment') {
      setSubmissionAssignmentId(action.assignmentId);
    } else if (action.type === 'grade-assignment') {
      setEvaluationAssignmentId(action.assignmentId);
    } else if (action.type === 'open-assignments') {
      navigateToView('assignments');
    } else if (action.type === 'open-courses') {
      navigateToView('courses');
    } else if (action.type === 'open-course') {
      navigateToView('course', action.courseName);
    } else if (action.type === 'open-followups') {
      navigateToView('tracking');
    }
  }

  async function addDeliverable(event, file) {
    event.preventDefault();
    const form = addFile(new FormData(event.currentTarget),file);
    if(!await save('activities',form)) return;
    setIsCreateAssignmentOpen(false);
    if(activeView!=='calendar')navigateToView('assignments');
    setToast('Actividad publicada para ' + (form.get('recipient')==='__all__' ? 'la cohorte' : form.get('recipient')));
  }

  async function submitDeliverable(id, answer, file, draft=false) {
    const form=addFile(new FormData(),file);
    form.set('answer',answer);
    form.set('draft',String(draft));
    if(!await save('activities/'+id+'/submit',form)) return;
    setSubmissionAssignmentId('');
    setToast(draft ? 'Borrador guardado. Aún debes confirmar la entrega.' : 'Entrega registrada.');
  }

  async function gradeDeliverable(id,grade,feedback,decision,rubricScores) {
    if(!await save('activities/'+id+'/grade',{grade,feedback,decision,rubricScores})) return;
    setEvaluationAssignmentId('');
    setToast('Calificación guardada.');
  }

  async function openEnrollment(person){
    await refresh();
    setEnrollment(person?{mode:'edit',user:{...person,role:'Postulante',canManageAccount:false}}:{mode:'create'});
  }

  function exportApplicants() {
    if (filteredApplicants.length === 0) {
      setToast('No hay postulantes para exportar con estos filtros.');
      return;
    }
    const safeCell = (value) => {
      const text = String(value).replace(/"/g, '""');
      return `"${/^[=+\-@]/.test(text) ? `'${text}` : text}"`;
    };
    const rows = [
      ['Postulante', 'Correo', 'Programa', 'Avance', 'Estado', 'Próximo plazo'],
      ...filteredApplicants.map(({ name, email, program, progress, status, due }) => [name, email, program, `${progress}%`, status, due]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(safeCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'postulantes-uide.csv';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
    setToast('Matriz CSV descargada.');
  }

  function openStudents(event){
    event.preventDefault();
    setQuery('');
    setStatusFilter('Todos los estados');
    navigateToView('students');
  }
  const studentFilters=<div className="table-toolbar">
                <label className="table-search"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Buscar por nombre o programa..." aria-label="Buscar postulantes por nombre o programa" /></label>
                <label className="filter-select"><span className="visually-hidden">Filtrar por estado</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option>Todos los estados</option>{[...new Set(visibleApplicants.map(p=>p.status))].map(status=><option key={status}>{status}</option>)}</select></label>
                <button className="button button-quiet" type="button" onClick={exportApplicants}><Icon name="download" /><span>Exportar</span></button>
              </div>;
  return (
    <div className="app-shell">
      <aside className="sidebar" aria-label="Navegación principal">
        <a className="brand" href="#inicio" aria-label="UIDE Posgrados, ir al inicio" onClick={(event) => { if (activeView !== 'dashboard') { event.preventDefault(); navigateToView('dashboard'); } }}>
          <span className="brand-mark">U</span><span className="brand-copy"><strong>UIDE</strong><span>POSGRADOS</span><small>Powered by ASU</small></span>
        </a>
        <div className="workspace-label">ESPACIO DE TRABAJO</div>
        <nav className="main-nav">
          {navigationItems.map((item) => <a className={`nav-link ${activeNavigation === item.label ? 'active' : ''}`} href={item.href} key={item.label} onClick={(event) => handleNavigationClick(event, item)} aria-label={item.label} aria-current={activeNavigation === item.label ? 'page' : undefined}><Icon name={item.icon} /><span>{item.label}</span>{item.count && <span className="nav-count">{item.count}</span>}{item.dot && <span className="nav-dot" />}</a>)}
          {isStudent && <button className="nav-link" type="button" aria-label="Asistente" onClick={() => setIsChatOpen(true)}><Icon name="help" /><span>Asistente</span></button>}
        </nav>
        <div className="sidebar-bottom">
          <div className="support-card"><span className="support-spark"><img src={henry} alt="" width="28" height="28"/></span><strong>¿Necesitas una mano?</strong><p>Henry está aquí para orientarte.</p><button className="support-link" type="button" onClick={() => setIsChatOpen(true)}>Hablar con Henry <span>↗</span></button></div>
          <button className="profile-button" type="button" onClick={()=>showPassword(true)} title="Cambiar contraseña">
            <span className="avatar avatar-user">{currentUser.initials}</span><span className="profile-copy"><strong>{currentUser.name}</strong><small>{currentUser.role} · Cambiar clave</small></span><span className="profile-more">↗</span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        {offline && <p role="alert">Sin conexión. Esperando al servidor…</p>}
        <header className="topbar">
          <div className="breadcrumbs"><span>Posgrados</span><span className="crumb-slash">/</span><strong>{["tracking","reports"].includes(activeView)?viewLabel(activeView):activeView==='calendar'?'Calendario':activeView==="students"?"Estudiantes":activeView === 'catalog' ? 'Maestrías' : activeView === 'users' ? viewLabel('users') : activeView === 'assignments' ? (isStudent ? 'Mis entregas' : 'Actividades académicas') : activeView === 'courses' ? 'Materias' : activeView === 'course' ? selectedCourseName : isStudent ? 'Mi espacio' : isTutor ? 'Mis postulantes' : 'Resumen'}</strong></div>
          <div className="topbar-actions">
            {!isStudent && activeView === 'dashboard' && <label className="global-search"><Icon name="search" /><input value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder="Buscar postulante..." aria-label="Buscar postulante" /><kbd>⌘ K</kbd></label>}
            <button className="icon-button henry-help" type="button" aria-label="Abrir Henry" onClick={() => setIsChatOpen(true)}><img src={henry} alt=""/></button>
            <button className="icon-button notification-button" type="button" aria-label="Consultar plazos" onClick={() => activeView === 'assignments' || isStudent ? navigateToView('assignments') : askAssistant('¿Qué vence hoy y mañana?')}><Icon name="bell" /><span className="notification-dot" /></button>
            <span className="topbar-divider" />
            <button className="topbar-user" type="button" onClick={()=>showPassword(true)} title="Cambiar contraseña" aria-label="Cambiar contraseña"><span className="avatar avatar-user">{currentUser.initials}</span><span className="topbar-user-name">{currentUser.name.split(' ')[0]}</span><span className="chevron">↗</span></button>
            <button className="session-exit" type="button" onClick={logout}>Salir</button>
          </div>
        </header>

        <Process key={activeView} onReports={()=>navigateToView("reports")} directory={["students","calendar","tracking","reports","users"].includes(activeView)} {...{state,save,refresh,selected,select}} toast={setToast}/>
        {!isStudent && ['tracking','reports'].includes(activeView) ?
          <FollowUp key={activeView} people={visibleApplicants} tasks={visibleTasks} team={team}
            select={select} assign={assignTask} createTask={createFollowUp} updateTask={updateFollowUp}
            manage={canManage} reports={activeView==='reports'}/>
        : activeView==='calendar' ?
          <Agenda items={visibleDeliverables} courses={studentCourses} student={isStudent}
            submit={setSubmissionAssignmentId} grade={setEvaluationAssignmentId} create={setIsCreateAssignmentOpen}/>
        : activeView==='students' ? <div className="page-wrap roster-page">
          <button className="back-link" onClick={()=>navigateToView('dashboard')}>← Volver al tablero</button>
          {canManage&&<button className="button button-primary enrollment-add" onClick={()=>openEnrollment()}>+ Crear estudiante</button>}
          <article className="panel applicants-panel">
            <div className="panel-heading"><div><h1>Estudiantes</h1><p>{isStudent?'Solo tú puedes consultar tu ficha desde esta cuenta.':isTutor?'Estudiantes de tus materias y tutorías.':currentUser.role==='Administrador'?'Todos los programas.':'Estudiantes de tus maestrías.'}</p></div>
              <strong className="course-count">{filteredApplicants.length} de {visibleApplicants.length}</strong></div>
            {!isStudent&&studentFilters}
            {filteredApplicants.map(p=><div className="roster-line" key={p.email}>
              <div className="person-cell"><span className={`avatar avatar-${p.color}`}>{p.initials}</span><span><strong>{p.name}</strong><small>{p.email}</small></span></div>
              <div>{p.program}<small>{p.progress}% de avance</small></div>
              <StatusBadge status={p.status}/>
              <div className="roster-actions"><button className="button button-outline" onClick={()=>select(p.email)}>Ver expediente</button>
              {canManage&&<button className="button button-outline" onClick={()=>openEnrollment(p)}>Editar matrícula</button>}</div>
            </div>)}
            {!filteredApplicants.length&&<p className="empty-state">No hay estudiantes para mostrar.</p>}
          </article>
        </div> : activeView==='catalog' && canManage
          ? <Catalog state={state} refresh={refresh} toast={setToast} users={()=>navigateToView('users')}/>
          : activeView === 'users' && canManage
          ? <Users state={state} refresh={refresh} toast={setToast} programs={programs.map(p=>p.name)} courses={studentCourses.map(c=>c.label)} />
          : activeView === 'assignments'
          ? <AssignmentsPage assignments={visibleDeliverables} isStudent={isStudent} canCreate={isTutor || canManage} onCreate={() => setIsCreateAssignmentOpen(true)} onSubmit={setSubmissionAssignmentId} onGrade={setEvaluationAssignmentId} onOpenCourse={(courseName) => navigateToView('course', courseName)} />
          : isStudent && activeView === 'courses'
            ? <StudentCoursesPage studentCourses={studentCourses} assignments={visibleDeliverables} onOpenCourse={(courseName) => navigateToView('course', courseName)} />
            : isStudent && activeView === 'course' && selectedCourse
              ? <CourseDetailPage course={selectedCourse} assignments={visibleDeliverables} onBack={() => navigateToView('courses')} onOpenAssignments={() => navigateToView('assignments')} onSubmitAssignment={setSubmissionAssignmentId} onAsk={askAssistant} />
              : isStudent
                ? <StudentDashboard openCalendar={()=>navigateToView('calendar')} studentCourses={studentCourses} user={currentUser} profile={studentProfile} assignments={visibleDeliverables} onAsk={askAssistant} onOpenCourse={(courseName) => navigateToView('course', courseName)} onOpenAssignments={() => navigateToView('assignments')} onSubmitAssignment={setSubmissionAssignmentId} />
                : <div className="page-wrap">
          <section className="welcome-row" id="inicio">
            <div><div className="eyebrow"><span className="eyebrow-line" /> {new Date().toLocaleDateString('es-EC',{dateStyle:'full'}).toUpperCase()} · {currentUser.role.toLocaleUpperCase('es')}</div><h1>Buenos días, {currentUser.name.split(' ')[0]} <span className="wave">✳</span></h1><p className="welcome-subtitle">{isTutor ? 'Gestiona tus materias, comparte contenidos y revisa las entregas de tus estudiantes.' : 'Consulta los docentes, estudiantes y entregas de cada materia.'}</p></div>
            {canManage && <button className="button button-primary" type="button" onClick={()=>openEnrollment()}><Icon name="plus" />Crear estudiante</button>}
          </section>

          <TeacherBoard key={boardKey} courses={studentCourses} people={visibleApplicants} items={visibleDeliverables} library={courseModules} save={save} select={select} grade={setEvaluationAssignmentId} create={setIsCreateAssignmentOpen} all={()=>navigateToView('assignments')} Icon={Icon} role={currentUser.role} manage={navigateToView}/>
          <Indicators state={state} select={select}/>
          {!isTutor && <section style={{marginBottom:20}}>
            <article className="panel programs-panel" id="programas">
              <div className="panel-heading"><div><h2>Programas activos</h2><p>Postulantes por programa</p></div><a className="text-link" href="#estudiantes" onClick={openStudents}>Ver todos <span>→</span></a></div>
              <div className="program-list">{overviewPrograms.map((program) => <div className="program-item" key={program.name}><div className={`program-icon program-${program.color}`}>{program.initials}</div><div className="program-info"><div className="program-title-row"><strong>{program.name}</strong><span>{program.count}</span></div><div className="progress-track"><span className={`progress-${program.color}`} style={{ width: `${program.progress}%` }} /></div><small>{program.progress}% de avance promedio</small></div></div>)}</div>
              <a className="panel-footer-link" href="#estudiantes" onClick={openStudents}>Explorar postulantes <span>→</span></a>
            </article>
          </section>}

          <section className="lower-grid">
            <article className="panel applicants-panel" id="postulantes">
              <div className="panel-heading applicants-heading"><div><h2>Postulantes recientes</h2><p>Un vistazo a quienes requieren seguimiento</p></div><a className="text-link" href="#estudiantes" onClick={openStudents}>Ver todos <span>→</span></a></div>
              {studentFilters}
              <div className="table-scroll"><table><thead><tr><th>POSTULANTE</th><th>PROGRAMA</th><th>AVANCE</th><th>ESTADO</th><th>PRÓXIMO PLAZO</th><th><span className="visually-hidden">Acciones</span></th></tr></thead><tbody>{filteredApplicants.map((person, index) => <tr key={`${person.email}-${index}`}><td><div className="person-cell"><span className={`avatar avatar-${person.color}`}>{person.initials}</span><span><strong>{person.name}</strong><small>{person.email}</small></span></div></td><td className="program-cell">{person.program}</td><td><div className="progress-cell"><span>{person.progress}%</span><span className="table-progress"><i style={{ width: `${person.progress}%` }} /></span></div></td><td><StatusBadge status={person.status} /><Risk p={person}/></td><td className={person.due === 'Completado' ? 'due-complete' : ''}>{person.due}</td><td><button className="row-more" type="button" aria-label={`Ver opciones para ${person.name}`} onClick={() => select(person.email)}>Ver</button></td></tr>)}</tbody></table>
                {filteredApplicants.length === 0 && <div className="empty-state">No encontramos postulantes con esos criterios. Prueba otra búsqueda.</div>}
              </div>
              <div className="table-footer"><span>Mostrando {filteredApplicants.length} de {visibleApplicants.length} postulantes asignados</span><span className="demo-count">Registros del campus</span></div>
            </article>

            <aside className="side-panels">
              <article className="panel assistant-plan-panel">
                <div className="panel-heading">
                  <div><span className="assistant-kicker"><i /> ASISTENTE ACADÉMICO</span><h2>{isTutor ? 'Tus seguimientos' : 'Prioridades para hoy'}</h2><p>{pendingTasks.length} acciones requieren seguimiento</p></div>
                  <span className="assistant-spark">✦</span>
                </div>
                {nextTask && <div className="assistant-summary">
                  <span className="summary-icon"><Icon name="alert" /></span>
                  <p><strong>Lo más próximo</strong>{nextTask.title} · vence {nextTask.due.toLocaleLowerCase('es')}</p>
                </div>}
                <div className="assistant-task-list">
                  {pendingTasks.map((task) => {
                    const recommended = recommendOwner(tasks, team);
                    return <div className="assistant-task" key={task.id}>
                      <div className={`task-priority ${task.daysLeft <= 1 ? 'task-urgent' : ''}`}><strong>{task.daysLeft === 0 ? 'HOY' : task.due.split(' ')[0]}</strong><small>{task.due.split(' ')[1]?.toUpperCase()}</small></div>
                      <div className="assistant-task-content">
                        <strong>{task.title}</strong>
                        <span>{task.applicant} · {task.due}</span>
                        {canManage
                          ? <label className="assignee-control">
                            <span>Responsable</span>
                            <select aria-label={`Asignar ${task.title} a una persona`} value={task.assignee} onChange={(event) => assignTask(task.id, event.target.value)}>
                              <option value="">Asignar responsable</option>
                              {team.map((member) => <option value={member.name} key={member.name}>{member.name} · {member.role}</option>)}
                            </select>
                          </label>
                          : <small className="task-owner-label">Responsable: {task.assignee}</small>}
                        {canManage && !task.assignee && <small className="assignee-recommendation">Sugerido: {recommended.name} · menor carga</small>}
                      </div>
                    </div>;
                  })}
                </div>
                <button className="panel-footer-link assistant-ask-link" type="button" onClick={() => askAssistant(isTutor ? '¿Qué seguimientos tengo pendientes hoy?' : '¿Qué tengo pendiente hoy y a quién le asigno cada acción?')}>{isTutor ? 'Revisar mis seguimientos' : 'Planificar con el asistente'} <Icon name="arrow" /></button>
              </article>
              <article className="panel deadlines-panel" id="plazos">
                <div className="panel-heading"><div><h2>Próximos plazos</h2><p>Lo que merece tu atención</p></div><span className="live-indicator"><i /> HOY</span></div>
                <div className="deadline-list">
                  {pendingTasks.slice(0, 3).map((task) => <div className="deadline-item" key={task.id}><span className={`deadline-date ${task.daysLeft <= 1 ? 'deadline-today' : ''}`}><strong>{task.due.split(' ')[0]}</strong><small>{task.due.split(' ')[1]?.toUpperCase()}</small></span><div className="deadline-copy"><strong>{task.title}</strong><span>{task.applicant} · {task.due}</span></div>{task.daysLeft <= 1 && <span className="deadline-tag tag-today">{task.daysLeft<0?'Vencida':task.daysLeft === 0 ? 'Hoy' : 'Mañana'}</span>}</div>)}
                  {pendingTasks.length === 0 && <p className="empty-deadlines">No tienes plazos pendientes en tu lista.</p>}
                </div>
                <button className="panel-footer-link assistant-ask-link" type="button" onClick={() => askAssistant(isTutor ? '¿Qué seguimientos vencen pronto?' : '¿Qué vence hoy y mañana?')}>Consultar próximos plazos <Icon name="arrow" /></button>
              </article>
              <article className="panel followup-panel">
                <div className="panel-heading"><div><h2>Seguimiento del equipo</h2><p>Acciones pendientes</p></div><button className="text-link" onClick={()=>navigateToView("tracking")}>Ver seguimiento →</button></div>
                <div className="followup-list">
                  {pendingTasks.slice(0, 3).map((task) => <div className="followup-item" key={task.id}><span className={`avatar avatar-small avatar-${task.applicant === 'Camila Ortega' ? 'peach' : task.applicant === 'Lucía Figueroa' ? 'rose' : 'mint'}`}>{task.applicant.split(' ').map((part) => part[0]).join('')}</span><div><strong>{task.assignee || 'Sin responsable'}</strong><p>{task.title} · <b>{task.applicant}</b></p></div><time>{task.due}</time></div>)}
                  {pendingTasks.length === 0 && <p className="empty-deadlines">No hay acciones asignadas por revisar.</p>}
                </div>
              </article>
            </aside>
          </section>


          <section className="reports-strip"><span className="reports-icon"><Icon name="document" /></span>
            <div><strong>Informe de seguimiento</strong><p>{filteredApplicants.length} estudiantes en esta vista · HTML interactivo para consultar sin conexión.</p></div>
            <button className="button button-outline" onClick={()=>navigateToView("reports")}>Ver informes</button>
            <button className="button button-primary" disabled={!filteredApplicants.length} onClick={()=>downloadReport(filteredApplicants)}>Descargar informe <Icon name="download" /></button>
          </section>
          <footer className="page-footer"><span>UIDE · Universidad Internacional del Ecuador · Powered by ASU</span><span>Campus de posgrados</span></footer>
        </div>}
      </main>

      <button className={`chat-launcher ${isChatOpen ? 'chat-launcher-open' : ''}`} type="button" aria-label={isChatOpen ? 'Cerrar Henry' : 'Abrir Henry'} aria-expanded={isChatOpen} aria-controls="chat-panel" onClick={() => setIsChatOpen((open) => !open)}>
        <span className="chat-launcher-icon"><img src={henry} alt=""/></span><span className="chat-launcher-label">Pregúntale a Henry</span><span className="chat-status-dot" />
      </button>
      {isChatOpen && <section className="chat-panel" id="chat-panel" aria-label="Chat con Henry">
        <header className="chat-header"><span className="chat-avatar"><img src={henry} alt=""/></span><span className="chat-header-copy"><strong>Henry · Asistente UIDE</strong><small><i /> {thinking ? "Consultando…" : "Disponible para orientarte"}</small></span><button className="henry-clear" type="button" onClick={clearChat} disabled={!messages.length}>Limpiar</button><button className="chat-close" type="button" aria-label="Cerrar chat" onClick={() => setIsChatOpen(false)}>×</button></header>
        <div className="chat-messages" ref={messageListRef} aria-live="polite" aria-relevant="additions"><div className="chat-date">HOY</div><div className="message-row assistant-row"><span className="message-avatar"><img src={henry} alt="Henry"/></span><div className="message-content"><div className="message-bubble">¡Hola, {currentUser.name.split(' ')[0]}! Soy <strong>Henry</strong>, el caballito de la UIDE. {isStudent?'Puedo ayudarte con tus materias, notas y entregas.':isTutor?'Puedo revisar tus grupos, tareas y entregas por calificar.':currentUser.role==='Administrador'?'Puedo consultar las cuentas, maestrías y actividades del campus.':'Puedo revisar estudiantes, materias y seguimientos de tus maestrías.'}</div><div className="assistant-action-list">{assistantWelcomeActions.map((action) => <button className="assistant-action-link" type="button" key={`${action.type}-${action.assignmentId || action.label}`} onClick={() => handleAssistantAction(action)}>{action.label}<Icon name="arrow" /></button>)}</div></div></div>
          {messages.map((message, index) => <div className={`message-row ${message.from === 'user' ? 'user-row' : 'assistant-row'}`} key={`${message.from}-${index}`}>{message.from === 'assistant' && <span className="message-avatar"><img src={henry} alt="Henry"/></span>}<div className="message-content"><div className="message-bubble">{message.text}</div>{message.source&&<small className="henry-source">{message.source==="campus"?"Consulta directa del campus":message.source==="local"?"IA local · Qwen":"Modo básico"}</small>}{message.actions?.length > 0 && <div className="assistant-action-list">{message.actions.map((action) => <button className="assistant-action-link" type="button" key={`${action.type}-${action.assignmentId || action.courseName || action.label}`} onClick={() => handleAssistantAction(action)}>{action.label}<Icon name="arrow" /></button>)}</div>}</div></div>)}
          {thinking && <div className="henry-wait" role="status">Henry está consultando… <button type="button" onClick={()=>{request.current?.abort();request.current=null;think(false);}}>Cancelar</button></div>}
          {messages.length === 0 && <div className="suggestion-list">{contextualSuggestions.map((suggestion) => <button className="suggestion-chip" type="button" key={suggestion} onClick={() => sendMessage(suggestion)}>{suggestion}</button>)}</div>}
        </div>
        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); sendMessage(); }}><label className="visually-hidden" htmlFor="chat-input">Escribe tu mensaje</label><input id="chat-input" value={chatInput} onChange={(event) => setChatInput(event.target.value)} type="text" maxLength={1000} placeholder="Pregúntale a Henry…" autoComplete="off" /><button type="submit" aria-label="Enviar mensaje" disabled={thinking||!chatInput.trim()}><span>➤</span></button></form>
        <div className="chat-disclaimer">Henry usa datos de tu rol e IA local. Verifica las respuestas.</div>
      </section>}

      {canManage&&enrollment&&<UserDialog studentOnly {...enrollment}
        subjects={studentCourses} calls={state.calls} programs={programs.map(p=>p.name)}
        tutors={team.filter(t=>t.role==='Tutor').map(t=>t.name)}
        close={()=>setEnrollment(null)} done={async()=>{await refresh();setEnrollment(null);setQuery('');setStatusFilter('Todos los estados');setToast('Matrícula guardada.')}}/>}
      {passwordOpen && <div className="modal-backdrop"><section className="modal" role="dialog" aria-label="Cambiar contraseña">
        <form onSubmit={async e=>{e.preventDefault(); if(await save('password',Object.fromEntries(new FormData(e.currentTarget)))) {showPassword(false);setToast('Contraseña actualizada.');}}}>
          <h2>Cambiar contraseña</h2>
          <label className="form-field">Clave actual<input name="current" type="password" autoComplete="current-password" required /></label>
          <label className="form-field">Nueva clave · mínimo 12 caracteres<input name="password" type="password" autoComplete="new-password" minLength="12" maxLength="128" required /></label>
          <div className="modal-actions"><button type="button" className="button" onClick={()=>showPassword(false)}>Cancelar</button><button className="button button-primary">Guardar</button></div>
        </form></section></div>}
      {isCreateAssignmentOpen && <CreateAssignmentModal initialDate={isCreateAssignmentOpen.date} initialCourse={typeof isCreateAssignmentOpen==='string'?isCreateAssignmentOpen:isCreateAssignmentOpen.course} calls={state.calls} courses={studentCourses} recipients={recipients} onCancel={() => setIsCreateAssignmentOpen(false)} onSubmit={addDeliverable} />}
      {assignmentForSubmission && <SubmitWork assignment={assignmentForSubmission} onCancel={() => setSubmissionAssignmentId('')} onSubmit={submitDeliverable} />}
      {assignmentForEvaluation && <EvaluationModal assignment={assignmentForEvaluation} onCancel={() => setEvaluationAssignmentId('')} onSubmit={gradeDeliverable} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

export default App;


