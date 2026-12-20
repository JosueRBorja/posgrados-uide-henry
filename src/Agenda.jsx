import React, {useState} from 'react';
import {asDate, campusDay, indexDays, period, shift, stateOf} from '../calendar.mjs';
import {Attachment} from './Work';
import './agenda.css';

const colors = ['#87365d','#216c63','#805c18','#465ba2','#754692','#1f6785'];
const weekdays = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
const format = (day, options) => asDate(day).toLocaleDateString('es-EC', {timeZone:'UTC', ...options});
const shortDate = day => format(day, {day:'numeric', month:'short'});
const tone = id => colors[(Number(id) || 0) % colors.length];

export function Tabs({options,value,change}){
  return <div className="campus-tabs">{options.map(t=><button key={t} aria-pressed={value===t} onClick={()=>change(t)}>{t}</button>)}</div>
}

function DayGrid({range, events, selected, choose, today, compact=false}) {
  return <div className={compact?'mini-days':'month-grid'}>
    {weekdays.map(d=><b key={d}>{compact?d[0]:d}</b>)}
    {range.days.map((day,i)=>{
      const tasks=events.get(day)||[];
      const labels=new Map();
      for(const task of tasks){
        const key=JSON.stringify([task.subjectId,task.title]);
        if(!labels.has(key)) labels.set(key,{task,count:0,done:true});
        const label=labels.get(key);
        label.count++;
        label.done &&= ['Entregada','Calificada'].includes(task.status);
      }
      return <button key={day} onClick={()=>choose(day)}
        style={i===0?{gridColumnStart:range.offset+1}:undefined}
        aria-current={day===today?'date':undefined} aria-pressed={day===selected}
        aria-label={day+' · '+tasks.length+' entregas'} className={tasks.length?'has-work':''}>
        <span>{Number(day.slice(-2))}</span>
        {!compact&&Array.from(labels.entries()).slice(0,3).map(([key,{task,count,done}])=>
          <small key={key} style={{'--tone':tone(task.subjectId)}} className={done?'sent':''} title={task.title}>
            {count>1?count+' × ':''}{task.title}
          </small>)}
        {!compact&&labels.size>3&&<em>+{labels.size-3}</em>}
      </button>
    })}
  </div>
}

function Activity({task,student,submit,grade,today}){
  const status=stateOf(task,today);
  return <details className="agenda-item" style={{'--tone':tone(task.subjectId)}}>
    <summary>
      <span><strong>{task.title}</strong><small>{task.course} · {student?task.instructor:task.recipient}</small></span>
      <b>{status}{task.grade!=null?' · '+task.grade+'%':''}</b>
    </summary>
    <p>{task.instructions}</p>
    {task.material?.file&&<Attachment item={task.material}/>}
    {task.feedback&&<p>Comentarios · {task.feedback}</p>}
    {student&&['Pendiente','Borrador'].includes(status)&&
      <button className="button button-primary" onClick={()=>submit(task.id)}>{task.draft?'Continuar borrador':'Preparar entrega'}</button>}
    {!student&&status==='Entregada'&&!task.closed&&
      <button className="button button-primary" onClick={()=>grade(task.id)}>Revisar y calificar</button>}
  </details>
}

export default function Agenda({items,courses,student,submit,grade,create}){
  const today=campusDay();
  const [anchor,move]=useState(today);
  const [view,setView]=useState('Mes');
  const [selected,select]=useState('');
  const [hidden,setHidden]=useState([]);
  const [status,setStatus]=useState('');
  const [query,search]=useState('');
  const weekly=view==='Semana';
  const range=period(anchor,weekly);
  const subjects=new Map(items.map(t=>[t.subjectId,t.course]));
  for(const c of courses) subjects.set(c.id,student?c.name:c.label);
  const matching=items.filter(t=>!hidden.includes(t.subjectId)
    && (!status||stateOf(t,today)===status)
    && [t.title,t.course,student?t.instructor:t.recipient].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const events=indexDays(matching);
  const dates=(selected?[selected]:range.days).filter(day=>events.has(day));
  const title=weekly?shortDate(range.start)+' – '+shortDate(range.end)+' · '+range.end.slice(0,4)
    :format(anchor,{month:'long',year:'numeric'});
  const enabled=courses.filter(c=>!hidden.includes(c.id));
  function navigate(day){
    move(day);
    select('');
  }
  function step(n){
    navigate(weekly?shift(anchor,n*7):shift(anchor,0,n));
  }
  function choose(day){
    move(day);
    select(selected===day?'':day);
  }
  function reset(){
    search('');
    setStatus('');
    setHidden([]);
    select('');
  }
  return <div className="page-wrap calendar-page">
    <header className="calendar-heading">
      <div><span className="section-eyebrow">PLANIFICACIÓN ACADÉMICA</span><h1>Calendario</h1></div>
      {!student&&<button className="button button-primary" disabled={!enabled.length}
        onClick={()=>create({course:enabled.length===1?enabled[0].label:'',date:selected>=today?selected:''})}>+ Crear actividad</button>}
    </header>
    <div className="calendar-layout">
      <section className="agenda" aria-label="Calendario de actividades">
        <header className="calendar-bar">
          <div><button onClick={()=>navigate(today)}>Hoy</button>
            <button aria-label={weekly?'Semana anterior':'Mes anterior'} onClick={()=>step(-1)}>‹</button>
            <button aria-label={weekly?'Semana siguiente':'Mes siguiente'} onClick={()=>step(1)}>›</button>
          </div>
          <h2 aria-live="polite">{title}</h2>
          <Tabs options={['Semana','Mes','Agenda']} value={view} change={v=>{setView(v);select('')}}/>
        </header>
        <div className="calendar-search">
          <input type="search" aria-label="Buscar actividades del calendario" placeholder={student?'Buscar actividad o docente':'Buscar actividad o estudiante'} value={query} onChange={e=>search(e.target.value)}/>
          <select aria-label="Estado de entrega" value={status} onChange={e=>setStatus(e.target.value)}>
            <option value="">Todos los estados</option>
            {['Pendiente',...(student?['Borrador']:[]),'Entregada','Calificada','Vencida','Cerrada'].map(s=><option key={s}>{s}</option>)}
          </select>
          <button onClick={reset}>Restablecer</button>
        </div>
        {view!=='Agenda'&&<DayGrid {...{range,events,selected,choose,today}}/>}
        <div className="agenda-list">
          <header><h3>{selected?'Entregas del '+shortDate(selected):weekly?'Entregas de la semana':'Entregas del mes'}</h3>
            {selected&&<button onClick={()=>select('')}>Ver período completo</button>}
          </header>
          {!dates.length&&<p>No hay actividades para estas fechas y filtros.</p>}
          {dates.map(day=><section key={day}>
            <h4>{format(day,{weekday:'long',day:'numeric',month:'long'})} · {events.get(day).length}</h4>
            {events.get(day).map(task=><Activity key={task.id} {...{task,student,submit,grade,today}}/>)}
          </section>)}
        </div>
      </section>
      <aside className="calendar-side" aria-label="Materias del calendario">
        <h3>{format(anchor,{month:'long',year:'numeric'})}</h3>
        <DayGrid compact range={period(anchor,false)} {...{events,selected,choose,today}}/>
        <fieldset><legend>Materias</legend>
          <div><button onClick={()=>setHidden([])}>Todas</button><button onClick={()=>setHidden([...subjects.keys()])}>Ninguna</button></div>
          {[...subjects].map(([id,name])=><label key={id}>
            <input type="checkbox" style={{accentColor:tone(id)}} checked={!hidden.includes(id)}
              onChange={e=>setHidden(e.target.checked?hidden.filter(x=>x!==id):[...hidden,id])}/>{name}
          </label>)}
          {!subjects.size&&<p>Sin materias asignadas.</p>}
        </fieldset>
      </aside>
    </div>
  </div>
}
