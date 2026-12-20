import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import './catalog.css';

function People({title,people,selected,setSelected}){
  const [term,search]=useState('');
  const visible=people.filter(p=>(p.name+' '+p.email).toLowerCase().includes(term.toLowerCase()));
  return <fieldset className="catalog-checks"><legend>{title} · {selected.length}</legend>
    <input type="search" aria-label={'Buscar '+title} placeholder="Buscar por nombre o correo" value={term} onChange={e=>search(e.target.value)}/>
    <div>{visible.map(p=><label key={p.email}>
      <input type="checkbox" value={p.name} checked={selected.includes(p.name)} onChange={e=>setSelected(e.target.checked?[...selected,p.name]:selected.filter(n=>n!==p.name))}/>
      <span>{p.name}{p.active?'':' (inactivo)'}<small>{p.program||p.email}</small></span>
    </label>)}
    {!visible.length && <p>No hay coincidencias.</p>}</div>
  </fieldset>;
}

function Editor({dialog,degree,state,close,done}){
  const {action,item}=dialog;
  const ref=useRef(null);
  const [busy,wait]=useState(false);
  const [error,warn]=useState('');
  const [mode,choose]=useState(item?.mode||'all');
  const [teachers,setTeachers]=useState(item?.teachers||[]);
  const [students,setStudents]=useState(item?.members||[]);
  const subject=action==='subject', transfer=action==='transfer';
  const archive=['degrees','subjects'].includes(action);
  const title=archive?(item.active?'Archivar':'Reactivar')+(action==='degrees'?' maestría':' materia'):transfer?'Trasladar estudiantes':(item?'Editar':'Crear')+(subject?' materia':' maestría');
  const enrolled=state.applicants.filter(p=>p.program===degree?.name);
  useEffect(()=>{ref.current.showModal()},[]);
  async function save(e){
    e.preventDefault();
    if(busy)return;
    wait(true);warn('');
    const data={...Object.fromEntries(new FormData(e.currentTarget)),id:item?.id,degree:degree?.id,teachers,students,mode,active:!item?.active};
    try{
      await api('catalog',{action,data});
      await done(action==='degree'?data.name:null);
    }catch(err){warn(err.status?err.message:'No se pudo conectar con el servidor.');wait(false);}
  }
  return <dialog className="modal user-dialog catalog-dialog" ref={ref} aria-labelledby="catalog-title" onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <form onSubmit={save}>
      <div className="modal-heading"><div><h2 id="catalog-title">{title}</h2>{action!=='degree'&&<p>{degree?.name}</p>}</div>
        <button type="button" className="modal-close" aria-label="Cerrar" disabled={busy} onClick={close}>×</button></div>
      {archive?<p><strong>{item.name}</strong> {item.active?'dejará de admitir nuevas actividades y entregas. El historial se conservará.':'volverá a estar disponible. Se conservarán las asignaciones anteriores.'}</p>:
        transfer?<><p>Cada estudiante pertenece a una sola maestría. El traslado reemplaza su programa, conserva el historial y lo inscribe en las materias de matrícula automática del nuevo programa.</p>
          <People title="Estudiantes de otras maestrías" people={state.applicants.filter(p=>p.program!==degree.name&&p.active)} selected={students} setSelected={setStudents}/></>:
        <>
          <label className="form-field">Nombre de la {subject?'materia':'maestría'}<input name="name" maxLength="100" required defaultValue={item?.name}/></label>
          {subject?<><label className="form-field">Código de materia<input required maxLength="24" name="code" defaultValue={item?.code} placeholder="Ej. INV-101"/></label>
            <label className="form-field">Descripción<textarea maxLength="1200" rows="3" name="description" defaultValue={item?.description} placeholder="Qué aprenderán los estudiantes"/></label>
            <People title="Profesores" people={(state.user.role==='Administrador'?state.users:state.team.map(t=>({...t,email:t.name,active:true}))).filter(u=>u.role==='Tutor'&&(u.active||item?.teachers.includes(u.name)))} selected={teachers} setSelected={setTeachers}/>
            <label className="form-field">Matrícula<select value={mode} onChange={e=>choose(e.target.value)}>
              {item?.mode==='legacy'&&<option value="legacy">Por tutor asignado (configuración anterior)</option>}
              <option value="all">Toda la maestría, incluidos futuros estudiantes</option>
              <option value="manual">Elegir estudiantes</option>
            </select></label>
            {mode==='manual'?<People title="Estudiantes" people={enrolled} selected={students} setSelected={setStudents}/>:<p>{enrolled.length} estudiantes en la maestría. {mode==='legacy'?'Cada profesor trabaja solo con sus tutorados.':'Los profesores seleccionados tendrán acceso al grupo completo.'}</p>}
          </>:<label className="form-field">Siglas<input name="initials" required maxLength="12" defaultValue={item?.initials} placeholder="Ej. MBA"/></label>}
        </>}
      {error&&<p role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="button button-outline" disabled={busy} onClick={close}>Cancelar</button>
        <button className="button button-primary" disabled={busy||(transfer&&!students.length)}>{busy?'Guardando…':item&&!archive?'Guardar cambios':title}</button></div>
    </form>
  </dialog>;
}

export default function Catalog({state,refresh,toast,users}){
  const {programs,courses,applicants}=state;
  const [selected,select]=useState(null);
  const [query,search]=useState('');
  const [dialog,open]=useState(null);
  const [notice,notify]=useState('');
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>notify(''),3000);return ()=>clearTimeout(timer)},[notice]);
  const degree=programs.find(p=>p.name===selected)||programs[0];
  const subjects=courses.filter(c=>c.degree===degree?.id);
  const roster=applicants.filter(p=>p.program===degree?.name);
  const faculty=[...new Set(subjects.filter(c=>c.active).flatMap(c=>c.teachers))];
  const coordinators=state.users.filter(u=>u.active&&u.role==='Coordinadora'&&u.areas.includes(degree?.name));
  async function done(name){
    await refresh();
    if(name){select(name);search('');}
    open(null);notify('Cambios guardados.');
  }
  return <div className="page-wrap catalog">
    <section className="welcome-row"><div><h1>Maestrías y materias</h1><p className="welcome-subtitle">Elige una maestría para organizar sus materias, profesores y estudiantes.</p></div>
      <button className="button button-primary" onClick={()=>open({action:'degree'})}>Crear maestría</button></section>
    <div className="catalog-notice" role="status">{notice}</div>
    <div className="catalog-grid">
      <aside className="panel degree-list">
        <input type="search" placeholder="Buscar maestría" aria-label="Buscar maestría" value={query} onChange={e=>search(e.target.value)}/>
        {programs.filter(p=>(p.name+' '+p.initials).toLowerCase().includes(query.toLowerCase())).map(p=><button key={p.id} aria-pressed={degree?.id===p.id} onClick={()=>select(p.name)}>
          <span>{p.initials}</span><div>{p.name}<small>{p.active?'Materias activas · '+courses.filter(c=>c.degree===p.id&&c.active).length:'Archivada'}</small></div>
        </button>)}
      </aside>
      {degree&&<section className="panel degree-detail">
        <div className="catalog-heading"><h2>{degree.name}</h2><div><button onClick={()=>open({action:'degree',item:degree})}>Editar maestría</button><button onClick={()=>open({action:'degrees',item:degree})}>{degree.active?'Archivar':'Reactivar'}</button></div></div>
        <p>Coordinación · {coordinators.map(u=>u.name).join(', ')||'Sin asignar'}</p>
        <details><summary>Profesores de la maestría ({faculty.length})</summary><p>{faculty.join(', ')||'Asigna profesores al crear o editar las materias.'}</p></details>
        <details><summary>Estudiantes de la maestría ({roster.length})</summary>{roster.map(p=><p key={p.email}>{p.name} · {p.email}</p>)}</details>
        <div className="catalog-links">{state.user.role==='Administrador'&&<button onClick={users}>Gestionar cuentas</button>}{state.user.role==='Administrador'&&!!degree.active&&<button onClick={()=>open({action:'transfer'})}>Trasladar estudiantes</button>}</div>
        <div className="catalog-heading subject-heading"><h2>Materias ({subjects.length})</h2>{!!degree.active&&<button className="button button-primary" onClick={()=>open({action:'subject'})}>Crear materia</button>}</div>
        {!subjects.length&&<p>Agrega la primera materia para asignar profesores y matricular estudiantes.</p>}
        {subjects.map(c=><article key={c.id}>
          <small>{c.code} · {c.active&&degree.active?'Activa':'Archivada'}</small><h3>{c.name}</h3>
          <p>Profesores · {c.teachers.join(', ')||'Sin asignar'}</p>
          <details><summary>Estudiantes ({c.members.length}) · {c.mode==='manual'?'Selección manual':c.mode==='legacy'?'Por tutor':'Toda la maestría'}</summary><p>{c.members.join(', ')||'Sin matrículas'}</p></details>
          {!!degree.active&&<div className="catalog-links"><button onClick={()=>open({action:'subject',item:c})}>Editar y asignar</button><button onClick={()=>open({action:'subjects',item:c})}>{c.active?'Archivar':'Reactivar'}</button></div>}
        </article>)}
      </section>}
    </div>
    {dialog&&<Editor {...{dialog,degree,state,done}} close={()=>open(null)}/>}
  </div>;
}
