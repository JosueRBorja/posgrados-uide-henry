import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import './users.css';

const roles={Postulante:'Estudiante',Tutor:'Profesor',Coordinadora:'Coordinador',Administrador:'Administrador'};
const headers=['Nombre','Correo','Maestría','Profesor'];
const fold=value=>String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

function ImportStudents({programs,tutors,rows,setRows,setError}) {
  async function template(){
    try {
      const {default:write}=await import('write-excel-file/browser');
      await write([headers.map(value=>({value,fontWeight:'bold'}))],{columns:headers.map(()=>({width:32}))}).toFile('Estudiantes.xlsx');
    } catch {setError('No se pudo descargar la plantilla.');}
  }
  async function read(event){
    setRows([]); setError('');
    const file=event.target.files[0];
    if(!file) return;
    if(!/\.xlsx$/i.test(file.name) || file.size>2097152) return setError('Selecciona un .xlsx de hasta 2 MB.');
    try {
      const {readSheet}=await import('read-excel-file/browser');
      const [head,...data]=await readSheet(file);
      if(headers.some((h,i)=>fold(head?.[i])!==fold(h))) return setError('Usa los encabezados y el orden de la plantilla.');
      if(!data.length || data.length>50) return setError('Incluye entre 1 y 50 estudiantes.');
      const parsed=data.map(row=>row.map(v=>String(v??'').trim())).map(([name,email,program,tutor])=>({name,email,program,tutor}));
      const invalid=parsed.findIndex(r=>!r.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.email) || !programs.includes(r.program) || !tutors.includes(r.tutor));
      if(invalid>=0) return setError('Fila '+(invalid+2)+': revisa el nombre, correo, maestría y profesor.');
      setRows(parsed);
    } catch {setError('No se pudo leer el libro. Usa la primera hoja de la plantilla.');}
  }
  return <>
    <p>Completa la primera hoja con hasta 50 estudiantes. Cada persona recibirá un enlace de activación en su correo y definirá su propia contraseña.</p>
    <button type="button" className="button button-outline" onClick={template}>Descargar plantilla Excel</button>
    <details><summary>Ver maestrías y profesores válidos</summary><p>{programs.join(' · ')}</p><p>{tutors.join(' · ')}</p></details>
    <label className="form-field">Archivo Excel (.xlsx)<input type="file" accept=".xlsx" onChange={read}/></label>
    {rows.length>0 && <><strong>Vista previa · {rows.length} estudiantes</strong><ol>{rows.map((row,i)=><li key={i}>{row.name} · {row.email}<br/>{row.program} · {row.tutor}</li>)}</ol></>}
  </>;
}

function Enrollment({program,user,subjects,calls}){
  const same=program===user?.program;
  const call=same && user.callId ? calls.find(c=>c.id===user.callId) : null;
  const available=subjects.filter(c=>c.program===program&&(!call||call.subjects.some(row=>row.subject===c.id)));
  const [ids,select]=useState(()=>available.filter(c=>call||(same?c.members.includes(user.name):c.mode!=='manual')).map(c=>c.id));
  if(!program)return null;
  return <fieldset className="enrollment-choice">
    <legend>Materias de matrícula · {ids.length} de {available.length}</legend>
    {user?.program&&!same&&<p>Al cambiar de maestría se reemplazarán las matrículas anteriores y se desvinculará la convocatoria anterior. Se conservará el historial.</p>}
    {call?<p>Materias obligatorias de la convocatoria {call.title}.</p>:
      available.length>0&&<div className="directory-actions">
        <button type="button" className="button button-outline" onClick={()=>select(available.map(c=>c.id))}>Seleccionar todas</button>
        <button type="button" className="button button-outline" onClick={()=>select([])}>Limpiar</button>
      </div>}
    {available.map(c=><label key={c.id}>
      <input type="checkbox" name="subjectIds" value={c.id} checked={ids.includes(c.id)} disabled={!!call}
        onChange={e=>select(e.target.checked?[...ids,c.id]:ids.filter(id=>id!==c.id))}/>
      {call&&<input type="hidden" name="subjectIds" value={c.id}/>}
      <span>{c.name}<small>{c.code} · {c.teachers.join(', ')||'Docente por asignar'}</small></span>
    </label>)}
    {!available.length?<p>Esta maestría no tiene materias activas disponibles.</p>:!ids.length&&<p>Se guardará la cuenta sin materias activas.</p>}
  </fieldset>;
}

export function UserDialog({studentOnly=false,subjects=[],calls=[],facultyOnly,mode,user,close,done,programs,courses,tutors}){
  const dialog=useRef(null);
  const [program,setProgram]=useState(user?.program||"");
  const [role,select]=useState(user?.role || (facultyOnly?'Tutor':'Postulante'));
  const [rows,setRows]=useState([]);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{dialog.current.showModal()},[]);
  const titles={create:studentOnly?'Crear estudiante':facultyOnly?'Crear profesor':'Crear usuario',edit:studentOnly?'Editar matrícula':'Editar usuario',active:user?.active?'Desactivar cuenta':'Reactivar cuenta',reset:'Restablecer contraseña',invite:'Reenviar invitación',import:'Importar estudiantes'};
  const editing=mode==='edit'||mode==='create';
  const options=[...new Set([...(role==='Tutor'?courses:role==='Coordinadora'?programs:[]),...(role===user?.role?(user.areas||[]):[])])];
  async function submit(e){
    e.preventDefault();
    if(busy) return;
    const form=new FormData(e.currentTarget);
    const data=mode==='import'?rows:mode==='active'?{active:!user.active}:{...Object.fromEntries(form),areas:form.getAll('areas')};
    if(editing&&role==='Postulante')data.subjectIds=form.getAll('subjectIds').map(Number);
    setError('');setBusy(true);
    try {
      await api('users',{action:mode,email:user?.email,data:mode==='invite'?{}:data});
      await done(mode==='import'?(rows.length===1?'1 estudiante registrado; invitación enviada por correo.':rows.length+' estudiantes registrados; invitaciones enviadas por correo.'):mode==='reset'?'Contraseña actualizada. Se cerraron las sesiones anteriores.':mode==='invite'?'Nueva invitación enviada.':'Cambios guardados.');
    } catch(err) {setError(err.status?err.message:'No se pudo conectar al servidor.');setBusy(false);}
  }
  return <dialog className="modal user-dialog" ref={dialog} aria-labelledby="user-title" onCancel={e=>{e.preventDefault();if(!busy) close();}}>
    <form onSubmit={submit}>
      <div className="modal-heading"><div><h2 id="user-title">{titles[mode]}</h2>{user && <p>{user.name} · {user.email}</p>}</div><button className="modal-close" aria-label="Cerrar" type="button" disabled={busy} onClick={close}>×</button></div>
      {editing && <>
        {studentOnly?<input type="hidden" name="role" value="Postulante"/>:facultyOnly?<input type="hidden" name="role" value="Tutor"/>:<label className="form-field">Rol<select name="role" value={role} onChange={e=>select(e.target.value)}>{Object.entries(roles).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select></label>}
        <label className="form-field">Nombre completo<input name="name" readOnly={user?.canManageAccount===false} required maxLength="80" defaultValue={user?.name}/></label>
        <label className="form-field">Correo electrónico<input type="email" name="email" readOnly={user?.canManageAccount===false} required maxLength="120" defaultValue={user?.email}/></label>
        {role==='Postulante' && <>
          <label className="form-field">Maestría<select name="program" required value={program} onChange={e=>setProgram(e.target.value)}><option value="">Selecciona una maestría</option>{user?.program&&!programs.includes(user.program)&&<option>{user.program}</option>}{programs.map(p=><option key={p}>{p}</option>)}</select></label>
          <label className="form-field">Profesor asignado<select name="tutor" required defaultValue={tutors.includes(user?.tutor)?user.tutor:''}><option value="">Selecciona un profesor activo</option>{tutors.map(t=><option key={t}>{t}</option>)}</select></label>
          <Enrollment key={program} {...{program,user,subjects,calls}}/>
          {!tutors.length && <p>Crea o reactiva un profesor antes de registrar estudiantes.</p>}
        </>}
        {!!options.length && <fieldset><legend>{role==='Tutor'?'Materias que puede impartir':'Maestrías que puede gestionar'}</legend>
          {role==="Tutor"?<FacultyPicker options={options} initial={user?.areas||[]}/>:options.map(area=><label key={area}><input name="areas" type="checkbox" value={area} defaultChecked={user?.areas.includes(area)}/>{area}</label>)}
        </fieldset>}
        {role==='Tutor' && <p>En Maestrías puedes matricular estudiantes en cada materia. El tutor personal se asigna desde la cuenta del estudiante.</p>}
        {role==='Administrador' && <p>Tendrá acceso a todas las cuentas, maestrías y entregas.</p>}
        {mode==='edit' && <p>Al guardar se cerrarán las sesiones de esta cuenta.</p>}
      </>}
      {(mode==='create'||mode==='reset') && <label className="form-field">{mode==='reset'?'Nueva contraseña':'Contraseña inicial'}<input required type="password" name="password" autoComplete="new-password" minLength="12" maxLength="128"/><small>Mínimo 12 caracteres. Comparte la clave en privado.</small></label>}
      {mode==='active' && <p>{user.active?'Se cerrarán sus sesiones y no podrá entrar. Se conservarán sus datos y asignaciones.':'Volverá a tener acceso con su contraseña y asignaciones actuales.'}</p>}
      {mode==='invite'&&<p>Se generará un enlace de un solo uso, válido por 24 horas. La persona definirá su contraseña al activarlo. Requiere correo saliente configurado.</p>}
      {mode==='import' && <ImportStudents {...{programs,tutors,rows,setRows,setError}}/>}
      {error && <p role="alert">{error}</p>}
      <div className="modal-actions"><button className="button button-outline" type="button" disabled={busy} onClick={close}>Cancelar</button><button className="button button-primary" disabled={busy || (mode==='import'&&!rows.length)}>{busy?'Guardando…':mode==='edit'?'Guardar cambios':mode==='import'?'Confirmar importación':titles[mode]}</button></div>
    </form>
  </dialog>;
}

function FacultyPicker({options,initial}){
  const [selected,setSelected]=useState(initial);
  const groups=new Map();
  for(const area of options){
    const split=area.lastIndexOf(' · ');
    const program=split<0?'Otras asignaciones':area.slice(split+3);
    if(!groups.has(program)) groups.set(program,[]);
    groups.get(program).push(area);
  }
  function toggle(areas,checked){
    setSelected(previous=>checked?[...new Set([...previous,...areas])]:previous.filter(a=>!areas.includes(a)));
  }
  return [...groups].map(([program,areas])=>{
    const count=areas.filter(a=>selected.includes(a)).length;
    return <section key={program} className="faculty-group">
      <header><strong>{program} · {count}/{areas.length}</strong>
        <button type="button" onClick={()=>toggle(areas,count!==areas.length)}>{count===areas.length?'Desmarcar todas':'Seleccionar todas'}</button>
      </header>
      {areas.map(area=><label key={area}><input type="checkbox" name="areas" aria-label={area} value={area} checked={selected.includes(area)} onChange={e=>toggle([area],e.target.checked)}/>{area.endsWith(' · '+program)?area.slice(0,-program.length-3):area}</label>)}
    </section>
  });
}

function Assignments({user}){
  if(user.program) return <small>{user.program} · {user.tutor}</small>;
  if(user.role==='Administrador') return <small>Acceso global</small>;
  if(!user.areas.length) return <small>Sin asignaciones</small>;
  const groups=new Map();
  for(const area of user.areas){
    const split=user.role==='Tutor'?area.lastIndexOf(' · '):-1;
    const program=split<0?area:area.slice(split+3);
    if(!groups.has(program)) groups.set(program,[]);
    if(split>=0) groups.get(program).push(area.slice(0,split));
  }
  const count=groups.size;
  return <details className="area-list">
    <summary>{count} {count===1?'maestría':'maestrías'}{user.role==='Tutor'&&' · '+user.areas.length+(user.areas.length===1?' materia':' materias')}</summary>
    {[...groups].map(([name,subjects])=><section key={name}><strong>{name}</strong>
      {!!subjects.length&&<ul>{subjects.map(subject=><li key={subject}>{subject}</li>)}</ul>}
    </section>)}
  </details>;
}

export default function Users({state,refresh,programs,courses,toast}){
  const [search,find]=useState('');
  const [role,filter]=useState('');
  const [degree,scope]=useState('');
  const [modal,open]=useState(null);
  const facultyOnly=state.user.role==="Coordinadora";
  const users=facultyOnly?(state.faculty||[]):state.users.map(u=>({...u,...state.applicants.find(p=>p.email===u.email)}));
  const tutors=users.filter(u=>u.role==='Tutor' && u.active).map(u=>u.name);
  const list=users.filter(u=>(!role||u.role===role) && (!degree||u.program===degree||u.areas.includes(degree)||u.areas.some(a=>a.endsWith(' · '+degree))||state.applicants.some(p=>p.program===degree&&p.tutor===u.name)) && fold([u.name,u.email,u.tutor,...u.areas].join(' ')).includes(fold(search.trim())));
  return <div className="page-wrap directory">
    <section className="welcome-row"><div><h1>{facultyOnly?'Profesores':'Usuarios'}</h1><p className="welcome-subtitle">{facultyOnly?'Gestiona tus profesores. Para vincular a otro docente existente, usa Maestrías → Editar y asignar.':'Gestiona accesos, materias y responsables de cada maestría.'}</p></div>
      <div className="directory-actions">{!facultyOnly&&<button className="button button-outline" onClick={()=>open({mode:'import'})}>Importar Excel</button>}<button className="button button-primary" onClick={()=>open({mode:'create'})}>{facultyOnly?'Crear profesor':'Crear usuario'}</button></div>
    </section>
    <section className="panel">
      <div className="directory-filters">
        <input type="search" placeholder="Buscar por nombre o correo" aria-label="Buscar usuarios" value={search} onChange={e=>find(e.target.value)}/>
        <select hidden={facultyOnly} aria-label="Filtrar por rol" value={role} onChange={e=>filter(e.target.value)}><option value="">Todos los roles</option>{Object.entries(roles).map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>
        <select aria-label="Filtrar por maestría" value={degree} onChange={e=>scope(e.target.value)}><option value="">Todas las maestrías</option>{programs.map(p=><option key={p}>{p}</option>)}</select>
      </div>
      <div className="directory-count">{list.length} de {users.length} cuentas · {users.filter(u=>u.active).length} activas</div>
      {list.map(user=><article key={user.email} className="directory-row">
        <div><strong>{user.name}</strong><small>{user.email}</small></div>
        <div><strong>{roles[user.role]}</strong><Assignments user={user}/></div>
        <span className={user.activationPending?'pending':user.active?'enabled':'disabled'}>{user.activationPending?'Invitación pendiente':user.active?'Activa':'Inactiva'}</span>
        {user.email===state.user.email?<span>Tu cuenta</span>:<div className="directory-actions">
          <button onClick={()=>open({mode:'edit',user})}>{user.canManageAccount===false?"Asignar materias":"Editar"}</button>
          {user.canManageAccount!==false&&<>{user.activationPending?<button onClick={()=>open({mode:'invite',user})}>Reenviar invitación</button>:<button onClick={()=>open({mode:'reset',user})}>Restablecer clave</button>}
          <button onClick={()=>open({mode:'active',user})}>{user.active?'Desactivar':'Reactivar'}</button></>}
        </div>}
      </article>)}
      {!list.length && <p className="empty-state">No hay coincidencias. Prueba con otro nombre o filtro.</p>}
    </section>
    {modal && <UserDialog subjects={state.courses.filter(c=>c.active&&c.degreeActive)} calls={state.calls} facultyOnly={facultyOnly} {...modal} {...{programs,courses,tutors}} close={()=>open(null)} done={async msg=>{await refresh();open(null);toast(msg);find('');filter('');scope('');}}/>}
  </div>;
}

