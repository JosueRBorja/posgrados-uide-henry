import React,{useState} from 'react';
import {Risk,Downloads} from './Process';
import {downloadReport} from './report';
import './follow-up.css';

export default function FollowUp({people,tasks,team,assign,createTask,updateTask,manage,select,reports}){
  const [query,search]=useState('');
  const [program,filter]=useState('');
  const [risk,choose]=useState('');
  const [section,show]=useState('Estudiantes');
  const [creating,showForm]=useState(false);
  const [taskError,setTaskError]=useState('');
  const rows=people.filter(p=>(!program||program===p.program)&&(!risk||risk===p.risk)
    && [p.name,p.tutor,p.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const byName=new Map(rows.map(p=>[p.name,p]));
  const actions=tasks.filter(t=>byName.has(t.applicant)||(!program&&!risk&&!query))
    .sort((a,b)=>(a.daysLeft??0)-(b.daysLeft??0));
  const pending=actions.filter(t=>!['Completada','Cancelada'].includes(t.status));
  const contacts=rows.flatMap(p=>p.contacts.map(c=>({...c,person:p}))).sort((a,b)=>b.created.localeCompare(a.created));
  const average=rows.length?Math.round(rows.reduce((sum,p)=>sum+p.progress,0)/rows.length)+'%':'—';
  const open=p=><button className="button button-outline" onClick={()=>select(p.email)}>Ver expediente</button>;
  return <div className="page-wrap tracking">
    <header><div><span className="section-eyebrow">GESTIÓN ACADÉMICA</span>
      <h1>{reports?'Informes':'Seguimiento'}</h1>
      <p>{reports?'El informe interactivo incluye solo los estudiantes filtrados.':'Abre un expediente para registrar un contacto, acuerdos y próximas acciones.'}</p></div>
      <button className="button button-primary" disabled={!rows.length} onClick={()=>downloadReport(rows)}>Descargar informe HTML</button>
    </header>
    <div className="tracking-tools">
      <input type="search" placeholder="Buscar estudiante, correo o tutor" aria-label="Buscar estudiante, correo o tutor" value={query} onChange={e=>search(e.target.value)}/>
      <select aria-label="Maestría" value={program} onChange={e=>filter(e.target.value)}><option value="">Todas las maestrías</option>{[...new Set(people.map(p=>p.program))].map(p=><option key={p}>{p}</option>)}</select>
      <select aria-label="Riesgo" value={risk} onChange={e=>choose(e.target.value)}><option value="">Todos los riesgos</option>{['Alto','Medio','Bajo'].map(r=><option key={r} value={r}>Riesgo {r.toLowerCase()}</option>)}</select>
      <button className="button button-outline" onClick={()=>{search('');filter('');choose('')}}>Limpiar</button>
    </div>
    <div className="tracking-stats">{[['Estudiantes',rows.length],['Avance promedio',average],['Riesgo alto',rows.filter(p=>p.risk==='Alto').length],['Acciones pendientes',pending.length]].map(([label,value])=>
      <article key={label}>{label}<strong>{value}</strong></article>)}</div>
    {reports?<div className="tracking-box"><h2>Descargas completas sin filtros</h2>
      <p>Matriz de estudiantes <Downloads type="general"/></p><p>Historial de seguimientos <Downloads type="seguimientos"/></p></div>:
      <div className="campus-tabs">{['Estudiantes','Acciones','Contactos'].map(t=><button key={t} aria-pressed={section===t} onClick={()=>show(t)}>{t}</button>)}</div>}
    {!reports&&section==='Acciones'&&manage&&<section className="tracking-box">
      {!creating?<button className="button button-primary" onClick={()=>showForm(true)}>Crear acción de seguimiento</button>:
        <form className="followup-create" onSubmit={async e=>{
          e.preventDefault();setTaskError('');
          const values=Object.fromEntries(new FormData(e.currentTarget));
          if(await createTask(values))showForm(false);
          else setTaskError('No se pudo crear la acción. Revisa los datos y tu conexión.');
        }}>
          <h2>Nueva acción</h2>
          <label>Estudiante<select name="applicant" required defaultValue=""><option value="" disabled>Selecciona un estudiante</option>{rows.map(p=><option key={p.email} value={p.name}>{p.name} · {p.program}</option>)}</select></label>
          <label>Acción<input name="title" required maxLength="100" placeholder="Ej. Confirmar recepción de documentos"/></label>
          <div className="followup-create-row">
            <label>Tipo<select name="type"><option>Seguimiento</option><option>Revisión de evidencia</option><option>Administrativa</option></select></label>
            <label>Fecha límite<input name="dueDate" type="date" min={new Date(Date.now()-18000000).toISOString().slice(0,10)} required/></label>
          </div>
          <div className="followup-create-row">
            <label>Prioridad<select name="priority"><option>Planificada</option><option>Urgente</option></select></label>
            <label>Responsable<select name="assignee" defaultValue=""><option value="">Sin responsable</option>{team.map(m=><option key={m.name} value={m.name}>{m.name} · {m.role}</option>)}</select></label>
          </div>
          {taskError&&<p role="alert">{taskError}</p>}
          <div className="directory-actions"><button type="button" className="button button-outline" onClick={()=>{showForm(false);setTaskError('')}}>Cancelar</button><button className="button button-primary">Guardar acción</button></div>
        </form>}
    </section>}
    <section className="tracking-box">
      <h2>{reports?'Informes individuales':section}</h2>
      {section==='Estudiantes'&&rows.map(p=><article key={p.email}>
        <div><strong>{p.name}</strong><small>{p.program} · {p.tutor}</small></div>
        <div><Risk p={p}/><small>{p.progress}% de avance · {p.contacts.length} contactos</small></div>
        {reports?<Downloads type="individual" email={p.email}/>:open(p)}
      </article>)}
      {section==='Acciones'&&actions.map(t=><article key={t.id}>
        <div><strong>{t.title}</strong><small>{t.applicant} · {t.due} · {t.status==='Completada'?t.status:t.status==='Cancelada'?'Cancelada':t.daysLeft<0?'Vencida':t.status}</small><small>{t.type} · Prioridad {t.priority||'Planificada'}</small></div>
        {manage?<select aria-label={'Responsable de '+t.title} value={t.assignee} onChange={e=>assign(t.id,e.target.value)}>
          <option value="">Sin responsable</option>{team.map(m=><option key={m.name}>{m.name}</option>)}</select>:<span>{t.assignee}</span>}
        <div className="followup-task-actions">
          {!['Completada','Cancelada'].includes(t.status)&&<>
            {t.status==='Pendiente'&&<button className="button button-outline" onClick={()=>updateTask(t.id,'En progreso')}>Iniciar</button>}
            <button className="button button-primary" onClick={()=>updateTask(t.id,'Completada')}>Completar</button>
          </>}
          {manage&&['Completada','Cancelada'].includes(t.status)&&<button className="button button-outline" onClick={()=>updateTask(t.id,'Pendiente')}>Reabrir</button>}
          {byName.has(t.applicant)&&open(byName.get(t.applicant))}
        </div>
      </article>)}
      {section==='Contactos'&&contacts.map(c=><article key={c.id}>
        <div><strong>{c.person.name}</strong><small>{new Date(c.created).toLocaleDateString('es-EC')} · {c.actor} · {c.channel}</small></div>
        <div>{c.status}<small>Próxima acción · {c.next||'Sin definir'}</small></div>{open(c.person)}
      </article>)}
      {!(section==='Contactos'?contacts:section==='Acciones'?actions:rows).length&&<p>No hay registros para esta selección.</p>}
    </section>
  </div>
}
