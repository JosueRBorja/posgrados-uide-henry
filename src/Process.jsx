import ContactDraft from './ContactDraft';
import {useState,useRef,useEffect} from 'react';
import {api} from './api';
import './process.css';
const date=v=>v?new Date(v).toLocaleString('es-EC',{timeZone:'America/Guayaquil'}):'Sin fecha registrada';
const button='button button-primary';
const outline='button button-outline';
function Input({label,name,value,options,...props}){
  return <label className="form-field">{label}{options?<select name={name} required defaultValue={value}>{options.map(x=><option key={x}>{x}</option>)}</select>:<input name={name} defaultValue={value} required maxLength={120} {...props}/>}</label>
}
function Sheet({title,close,children}){
  const ref=useRef(null);
  useEffect(()=>{ref.current.showModal()},[]);
  return <dialog ref={ref} onCancel={close} className="modal user-dialog process" aria-label={title}><div className="modal-heading"><h2>{title}</h2><button type="button" className="modal-close" onClick={close} aria-label="Cerrar">×</button></div>{children}</dialog>
}
function Form({path,done,children,submit,transform}){
  const [error,set]=useState(''),[busy,wait]=useState(false);
  return <form onSubmit={async e=>{
    e.preventDefault();if(busy)return;
    const form=new FormData(e.currentTarget);
    const values=Object.fromEntries(form);
    wait(true);set('');
    try{await api(path,transform?transform(values,form):values);e.target.reset();await done(values);}
    catch(err){set(err.message)}finally{wait(false)}
  }}>{children}{error&&<p role="alert">{error}</p>}<button disabled={busy} className={button}>{busy?'Guardando…':submit}</button></form>
}
function Options({calls}){
  const [id,select]=useState('');
  const c=calls.find(c=>c.id===+id);
  return <><label className="form-field">Maestría y convocatoria<select required value={id} name="callId" onChange={e=>select(e.target.value)}><option value="">Selecciona una convocatoria</option>{calls.map(x=><option key={x.id} value={x.id}>{x.program} · {x.title}</option>)}</select></label>
    {c&&<p>{c.start} al {c.end} · Mínimo {c.minimum}/100<br/>{c.requirements}</p>}</>
}
export function Signup({login}){
  const [calls,set]=useState(null);
  return <><button className={outline} onClick={async()=>{try{set(await api('public/calls'))}catch{alert('No se pudieron consultar las convocatorias.')}}}>Crear cuenta de postulante</button>
  {calls&&<Sheet title="Registro e inscripción" close={()=>set(null)}>{!calls.length?<p>No hay convocatorias abiertas. Consulta con coordinación.</p>:<Form path="public/register" done={v=>login(v.email,v.password)} submit="Crear cuenta e inscribirme">
    <Options calls={calls}/><Input label="Nombre completo" name="name" maxLength={80}/><Input name="email" type="email" label="Correo"/><Input name="password" type="password" minLength={12} label="Contraseña · mínimo 12 caracteres" autoComplete="new-password"/>
  </Form>}</Sheet>}</>
}
function CallEditor({state,item,done}){
  const [degree,set]=useState(item.degree||'');
  const subjects=state.courses.filter(c=>c.degree===+degree&&c.active);
  return <Form path="calls" submit="Guardar convocatoria" done={done} transform={(v,f)=>({...v,id:item.id,subjects:f.getAll('course').map(id=>({subject:+id,minimum:v['min'+id],requirements:v['req'+id]}))})}>
    <label className="form-field">Maestría<select name="degree" required value={degree} onChange={e=>set(e.target.value)}><option value="">Selecciona</option>{state.programs.filter(d=>d.active&&(!item.id||item.degree===d.id)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
    <Input name="title" label="Nombre de convocatoria" value={item.title}/><Input label="Tutor responsable" name="tutor" options={state.team.filter(t=>t.role==='Tutor').map(t=>t.name)} value={item.tutor}/>
    <div className="duo"><Input label="Inicio" type="date" name="start" value={item.start}/><Input label="Cierre" type="date" name="end" value={item.end}/></div>
    <Input label="Nota mínima global" type="number" min={0} max={100} name="minimum" value={item.minimum??70}/><Input label="Requisitos de aprobación" name="requirements" value={item.requirements}/>
    <h3>Cursos preparatorios</h3><p>Marca los cursos de la convocatoria y define sus requisitos.</p>
    {subjects.map(c=>{const r=item.subjects?.find(x=>x.subject===c.id);return <fieldset key={c.id}><label><input name="course" type="checkbox" value={c.id} defaultChecked={!!r}/>{c.name}</label>
      <Input name={'min'+c.id} label="Nota mínima" type="number" min={0} max={100} value={r?.minimum??70} required={false}/><Input name={'req'+c.id} label="Requisito del curso" value={r?.requirements||'Aprobar todas las evidencias'} required={false}/></fieldset>})}
  </Form>
}
export function Downloads({type,email}){
  return <span className="downloads">{['pdf','xlsx'].map(fmt=><a key={fmt} href={'/api/report/'+type+'/'+fmt+(email?'?email='+encodeURIComponent(email):'')} download>{fmt==='pdf'?'PDF':'Excel'}</a>)}</span>
}
const contactFields={action:'Acción realizada',result:'Resultado',notes:'Observaciones',commitments:'Compromisos',recommendations:'Recomendaciones',next:'Próxima acción',response:'Respuesta del postulante'};
function FileCard({p,state,done}){
  const student=state.user.role==='Postulante';
  const call=state.calls.find(c=>c.id===p.callId);
  return <>
    <h3>{p.name}</h3><p>{p.email} · {p.program} · {p.call||'Sin convocatoria'}<br/>Tutor: {p.tutor} · Inscripción: {date(p.registeredAt)}</p>
    <p>{p.courses.join(' · ')}</p>
    {call&&<details><summary>Requisitos de aprobación</summary><p>{call.minimum}/100 · {call.requirements}</p>{call.subjects.map(c=><p key={c.subject}>{state.courses.find(x=>x.id===c.subject)?.name||'Curso'} · {c.minimum}/100 · {c.requirements}</p>)}</details>}
    <p><Risk p={p}/> {p.progress}% entregado · {p.score}/100 ponderado · {p.days===null?'Sin plazos':p.days<0?'Plazo vencido':p.days+' días restantes'}</p>
    {!!p.riskReasons?.length&&<details className="risk-explanation"><summary>Factores del indicador</summary><ul>{p.riskReasons.map(reason=><li key={reason}>{reason}</li>)}</ul><small>Es una alerta de seguimiento, no una decisión académica.</small></details>}
    <Downloads type="individual" email={p.email}/>
    {student&&<>
    <details><summary>Completar o actualizar perfil</summary><Form path="profile" done={done} submit="Guardar perfil">{Object.entries({phone:'Teléfono',city:'Ciudad',document:'Documento de identidad',address:'Dirección'}).map(([k,l])=><Input key={k} name={k} label={l} value={p[k]}/>)}</Form></details>
    <details><summary>Inscribirme en una convocatoria</summary><Form path="profile" done={done} submit="Confirmar inscripción"><Options calls={state.openCalls}/></Form></details></>}
    <details><summary>Actividades y evidencias</summary>{state.deliverables.filter(a=>a.recipient===p.name).map(a=><p key={a.id}>{a.title} · {a.kind||'Actividad'} · {a.decision||a.status} · {a.dueDate}<br/>{a.feedback}</p>)}</details>
    {!student&&<ContactDraft key={p.email} person={p}/>}
    {!student&&<details><summary>Registrar seguimiento</summary><Form path="contacts" transform={(v,f)=>f} done={done} submit="Guardar seguimiento">
      <input name="email" type="hidden" value={p.email}/><Input name="channel" label="Tipo de contacto" options={['Llamada telefónica','Correo electrónico','WhatsApp','Videoconferencia','Reunión presencial']}/>
      {Object.entries(contactFields).map(([k,l])=><Input key={k} name={k} label={l} required={k!=='response'} maxLength={1200}/>)}
      <Input label="Estado del caso" name="status" options={['Abierto','Sin respuesta','En seguimiento','Cerrado']}/>
      <Input label="Adjuntar evidencia opcional · hasta 10 MB" name="file" type="file" required={false}/>
    </Form></details>}
    <h3>Seguimientos ({p.contacts.length})</h3>
    {p.contacts.map(c=><details key={c.id}><summary>#{c.id} · {c.channel} · {c.status}</summary><p>{date(c.created)} · {c.actor}</p>{Object.entries(contactFields).map(([k,l])=><p key={k}><b>{l}</b> · {c[k]||'—'}</p>)}
    {c.file&&<a href={'/api/files/'+c.file.id} download>{c.file.name}</a>}
    {c.studentReply?<p>{date(c.replyAt)} · {c.studentReply}</p>:student&&<Form path="response" done={done} transform={v=>({...v,id:c.id})} submit="Enviar respuesta"><Input name="response" label="Tu respuesta"/></Form>}</details>)}
    <h3>Historial</h3><Timeline rows={p.timeline}/>
  </>
}
function Timeline({rows}){return rows.map(e=><p key={e.id}><b>#{e.id} · {e.action}</b><br/>{e.detail}<br/><small>{date(e.created)} · {e.actor} · {e.person}</small></p>)}
export function Risk({p}){
  const reason=p.riskReasons?.length?p.riskReasons.join('. '):'Sin factores de alerta detectados.';
  return <span className={'traffic '+p.risk} title={reason} aria-label={`Riesgo ${p.risk}. ${reason}`}>● {p.risk}</span>
}
export function Process({onReports,directory,state,save,refresh,toast,selected,select}){
  const [tab,set]=useState('');
  const [edit,change]=useState(null);
  const [backupBusy,waitBackup]=useState(false);
  const [backupError,setBackupError]=useState('');
  const admin=state.user.role==='Administrador',manager=admin||state.user.role==='Coordinadora',student=state.user.role==='Postulante';
  const p=state.applicants.find(x=>x.email===selected);
  function close(){set('');select('');change(null)}
  const [saved,notice]=useState(false);
  useEffect(()=>{if(!saved)return;const timer=setTimeout(()=>notice(false),3500);return ()=>clearTimeout(timer)},[saved]);
  async function done(){await refresh();change(null);notice(true);toast('Cambios guardados.');if(tab==='Configuración')close()}
  async function createBackup(){
    if(backupBusy)return;
    waitBackup(true);setBackupError('');
    try{await api('backup',{});await refresh();toast('Copia de seguridad creada en el servidor.')}
    catch(error){setBackupError(error.status?error.message:'No se pudo completar la copia de seguridad.')}
    finally{waitBackup(false)}
  }
  return <div className="process-links" hidden={directory&&!p}>
    {directory?null:student?<button className={outline} onClick={()=>select(state.user.email)}>Mi perfil y seguimiento</button>:<>
    {manager&&<button className={outline} onClick={()=>set('Convocatorias')}>Convocatorias</button>}
    <button className={outline} onClick={()=>set('Expedientes')}>Expedientes</button>
    <button className={outline} onClick={onReports}>Reportes</button>
    {admin&&<button className={outline} onClick={()=>set('Configuración')}>Configuración y auditoría</button>}</>}
    {(tab||p)&&<Sheet title={p?'Expediente individual':tab} close={close}>
      {saved&&<p role="status">Cambios guardados.</p>}
      {p?<FileCard {...{p,state,done}}/>:tab==='Expedientes'?state.applicants.map(x=><p key={x.email}><button className={outline} onClick={()=>select(x.email)}>{x.name}</button> <Risk p={x}/></p>):tab==='Convocatorias'?edit?<CallEditor item={edit} {...{state,done}}/>:<>
        <button className={button} onClick={()=>change({})}>Crear convocatoria</button>
        {state.calls.map(c=><article key={c.id}><h3>{c.title}</h3><p>{c.program} · {c.start} al {c.end} · {c.minimum}/100</p><p>{state.applicants.filter(x=>x.callId===c.id).map(x=>x.name).join(', ')||'Sin inscritos'}</p><button className={outline} onClick={()=>change(c)}>Editar convocatoria</button></article>)}
      </>:<>
        <Form path="settings" done={done} submit="Guardar parámetros"><Input type="number" name="inactive" label="Alto · días de inactividad" value={state.limits.inactive}/><Input type="number" name="near" label="Plazo próximo · días" value={state.limits.near}/><Input type="number" name="low" label="Medio · avance inferior a (%)" value={state.limits.low}/></Form>
        <section className="backup-settings"><h3>Copias de seguridad</h3><p>Se genera una copia diaria en el servidor y se conservan las 30 más recientes. Guarda otra copia cifrada fuera del equipo para protegerte ante daños o pérdida.</p>
          <button type="button" className={outline} disabled={backupBusy} onClick={createBackup}>{backupBusy?'Creando copia…':'Crear copia ahora'}</button>
          {backupError&&<p role="alert">{backupError}</p>}
          <ul>{(state.backups||[]).map(file=><li key={file.name}>{new Date(file.created).toLocaleString('es-EC')} · {(file.size/1048576).toFixed(1)} MB</li>)}</ul>
        </section>
        <details><summary>Correo · {state.smtp}</summary><p>Últimos 100 avisos. Por verificar indica un envío sin confirmación. Consulta al proveedor antes de repetirlo.</p>{state.mail.map(m=><p key={m.id}>{m.email} · {m.body} · {m.sent?'Aceptado · '+date(m.sent):m.error||'En cola'}</p>)}</details>
        <h3>Últimas acciones</h3><Timeline rows={state.audit}/>
      </>}
    </Sheet>}
  </div>
}
export function Indicators({state,select}){
  const [filter,set]=useState('');
  const students=state.applicants,contacts=students.flatMap(p=>p.contacts),work=state.deliverables.filter(a=>!a.closed);
  const pending=work.filter(a=>!a.submittedAt||a.decision==="Rechazada");
  const stats={'Postulantes':students.length,'Cursos activos':state.courses.filter(c=>c.active&&c.degreeActive).length,'Aprobados':students.filter(p=>p.status==='Aprobado').length,'En riesgo':students.filter(p=>p.risk!=='Bajo').length,'Cumplimiento':(work.length?Math.round(100*(work.length-pending.length)/work.length):0)+'%','Pendientes':pending.length,'Seguimientos':contacts.length,'Sin respuesta':contacts.filter(c=>c.status==='Sin respuesta'&&!c.response&&!c.studentReply).length};
  return <><section className="stats-grid">{Object.entries(stats).map(([k,v])=><article className="stat-card" key={k}><span className="stat-label">{k}</span><div className="stat-value">{v}</div></article>)}</section>
  <section className="panel process analytics"><h2>Riesgo y cumplimiento</h2>
  {['Alto','Medio','Bajo'].map(k=><button key={k} aria-pressed={filter===k} className={'traffic '+k} onClick={()=>set(filter===k?'':k)}>● {k} · {students.filter(p=>p.risk===k).length}</button>)}
  <p>{work.length-pending.length} entregadas · {pending.length} pendientes · {students.filter(p=>p.days<0).length} postulantes con retraso</p>
  {students.filter(p=>!filter||p.risk===filter).map(p=><button key={p.email} className="case-link" onClick={()=>select(p.email)}>{p.name} · {p.progress}% · {p.alert?'Plazo próximo o vencido':p.due}</button>)}
  <h3>Seguimientos por responsable</h3><p>{Array.from(new Set(contacts.map(c=>c.actor))).map(n=>n+' ('+contacts.filter(c=>c.actor===n).length+')').join(' · ')||'Aún no hay seguimientos registrados.'}</p></section></>
}
