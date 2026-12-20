import React,{useState} from 'react';
import './teacher.css';

export function modulesFor(course,library){
  return [...(library[course.original]||[]),...(course.posts||[]).filter(p=>p.kind==='module').map(p=>({
    ...p,status:'Publicado',summary:p.author,lessons:p.body.split('\n').filter(Boolean)
  }))];
}

export function Notices({course,empty=false}){
  const posts=(course.posts||[]).filter(p=>p.kind==='notice').reverse();
  if(!posts.length) return empty?<p>Aún no hay anuncios.</p>:null;
  return <section className="teach-notices"><h3>Anuncios recientes</h3>{posts.map(p=><article key={p.id}>
    <small>{p.author} · {new Date(p.created).toLocaleDateString('es-EC')}</small>
    <h4>{p.title}</h4><p>{p.body}</p></article>)}</section>
}

function Publish({course,kind,save}){
  const [open,toggle]=useState(false);
  const [pending,setPending]=useState(false);
  const module=kind==='module';
  if(!open)return <button className="button button-primary" onClick={()=>toggle(true)}>+ {module?'Nuevo módulo':'Nuevo anuncio'}</button>
  async function publish(event){
    event.preventDefault();
    setPending(true);
    const data=Object.fromEntries(new FormData(event.currentTarget));
    if(await save('teaching',{...data,kind,subject:course.id})) toggle(false);
    setPending(false);
  }
  return <form onSubmit={publish}>
    <label>Título<input required name="title" maxLength={120}/></label>
    <label>{module?'Contenido del módulo, un tema por línea':'Mensaje'}<textarea required name="body" rows={4} maxLength={4000}/></label>
    <small>Visible para todos los estudiantes de {course.label}.</small>
    <div><button disabled={pending} className="button button-primary">Publicar</button> <button type="button" className="button button-outline" onClick={()=>toggle(false)}>Cancelar</button></div>
  </form>
}

export default function TeacherBoard({courses,people,items,library,save,select,grade,create,all,Icon,role,manage}){
  const teacher=role==='Tutor';
  const admin=role==='Administrador';
  const [id,setId]=useState(null),[tab,setTab]=useState('Inicio');
  const [program,filter]=useState(''),[search,find]=useState(''),[more,expand]=useState(false);
  const list=courses.filter(c=>!program||c.program===program).sort((a,b)=>b.members.length-a.members.length);
  const course=courses.find(c=>c.id===id);
  const tasks=c=>items.filter(t=>t.subjectId===c.id);
  const reviews=c=>tasks(c).filter(t=>t.status==='Entregada');
  function go(c,page='Inicio'){
    setId(c?.id);setTab(page);find('');
    document.getElementById('mis-cursos')?.scrollIntoView({block:'start'});
  }
  const palette=['#20366f','#95345b','#287263','#906722','#514484','#21627f'];
  const color=c=>palette[(c.id-1)%palette.length];
  const add=<button className="button button-primary" onClick={()=>create(course?.label||true)}><Icon name="plus"/>Crear actividad</button>;
  if(!course)return <section id="mis-cursos" className="teach">
    <header className="quick-path"><div><span className="section-eyebrow">{teacher?"TABLERO DOCENTE":admin?"ADMINISTRACIÓN ACADÉMICA":"COORDINACIÓN ACADÉMICA"}</span><h2>{teacher?"Mis materias":"Materias"} · {list.length}</h2></div>
      <select aria-label="Filtrar por maestría" value={program} onChange={e=>{filter(e.target.value);expand(false)}}>
        <option value="">Todas las maestrías</option>{[...new Set(courses.map(c=>c.program))].map(p=><option key={p}>{p}</option>)}
      </select>
      <button className="button button-outline" onClick={all}>Actividades</button>{add}
    </header>
    {!teacher&&<div className="manage-tools">
      <strong>{new Set(list.flatMap(c=>c.members)).size} estudiantes · {new Set(list.flatMap(c=>c.teachers)).size} docentes · {list.reduce((n,c)=>n+reviews(c).length,0)} por calificar</strong>
      <button className="button button-outline" onClick={()=>manage('catalog')}>Gestionar maestrías</button>
      <button className="button button-outline" onClick={()=>manage('users')}>{admin?'Gestionar usuarios':'Gestionar profesores'}</button>
    </div>}
    <div className="teach-grid">{list.slice(0,more?undefined:6).map(c=><article key={c.id} style={{'--tone':color(c)}}>
      <button className="teach-cover" onClick={()=>go(c)}>
        <span>{c.code} <Icon name="arrow"/></span><strong>{c.name}</strong>
      </button>
      <div className="teach-meta">{c.program}{!teacher&&<small>Docente · {c.teachers.join(", ")||"Sin asignar"}</small>}</div>
      <footer>{[['people','Estudiantes',c.members.length],['document','Módulos',modulesFor(c,library).length],['clock','Por calificar',reviews(c).length]].map(([icon,title,n])=>
        <button key={title} onClick={()=>go(c,title)}><b><Icon name={icon}/> {n}</b>{title}</button>)}</footer>
    </article>)}</div>
    {!list.length&&<p>No tienes materias activas asignadas en esta selección.</p>}
    {list.length>6&&<button className="back-link" onClick={()=>expand(!more)}>{more?'Mostrar menos':'Ver las '+list.length+' materias'}</button>}
  </section>
  const rows=tasks(course).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  const roster=people.filter(p=>course.members.includes(p.name)&&[p.email,p.name].join(' ').toLowerCase().includes(search.toLowerCase()));
  const modules=modulesFor(course,library);
  const visible=tab==='Por calificar'?reviews(course):tab==='Calificaciones'?rows.filter(t=>t.status==='Calificada'):rows;
  return <section id="mis-cursos" className="teach" style={{'--tone':color(course)}}>
    <header className="quick-path"><div><button className="back-link" onClick={()=>go(null)}>← Todas las materias</button>
      <h2>{course.name}</h2><small>{course.code} · {course.program}</small></div>{add}</header>
    <div className="teach-tabs">{['Inicio','Estudiantes','Módulos','Actividades','Por calificar','Calificaciones'].map(t=>
      <button key={t} aria-pressed={t===tab} onClick={()=>setTab(t)}>{t}</button>)}</div>
    <div className="teach-pane" key={tab}>
      {tab==='Inicio'?<>
        <p>{course.description}</p><p><strong>Docentes</strong> · {course.teachers.join(', ')||'Sin asignar'}</p>
        <p>{course.members.length} estudiantes · {modules.length} módulos · {reviews(course).length} entregas por calificar</p>
        {teacher&&<Publish course={course} kind="notice" save={save}/>}<Notices course={course} empty/>
        <h3>Próximas entregas</h3>
        {[...new Set(rows.filter(t=>t.daysLeft>=0).map(t=>t.dueDate+' · '+t.title))].slice(0,5).map(s=><p key={s}>{s}</p>)}
        {!rows.some(t=>t.daysLeft>=0)&&<p>Sin próximos vencimientos.</p>}
      </>:tab==='Estudiantes'?<>
        <input type="search" placeholder="Buscar por nombre o correo" aria-label="Buscar estudiantes" value={search} onChange={e=>find(e.target.value)}/>
        {roster.map(p=><div className="teach-row" key={p.email}><div><strong>{p.name}</strong><small>{p.email}</small></div>
          <button className="button button-outline" onClick={()=>select(p.email)}>Ver expediente</button></div>)}
        {!roster.length&&<p>No hay estudiantes para mostrar.</p>}
      </>:tab==='Módulos'?<>
        {teacher&&<Publish course={course} kind="module" save={save}/>}
        {modules.map((m,i)=><details key={m.id??m.title}><summary>{i+1}. {m.title}</summary><p>{m.summary}</p>
          <ul>{m.lessons.map((l,j)=><li key={j}>{l}</li>)}</ul></details>)}
        {!modules.length&&<p>Aún no hay módulos publicados.</p>}
      </>:<>
        {visible.map(t=><div className="teach-row" key={t.id}><div><strong>{t.title}</strong><small>{t.recipient} · {t.dueDate}</small></div>
          {t.status==='Entregada'?<button className="button button-primary" onClick={()=>grade(t.id)}>Revisar y calificar</button>:<span>{t.status==='Calificada'?t.grade+'%':t.status}</span>}</div>)}
        {!visible.length&&<p>No hay registros en esta sección.</p>}
      </>}
    </div>
  </section>
}
