import {programs,studentCourses} from './seed.mjs';

export function installCatalog({app,query,db,transaction,check,field,accounts}){
  const degrees=()=>query('SELECT * FROM degrees ORDER BY id').all();
  const subjects=()=>query("SELECT s.*,d.name program,d.active degreeActive,s.name||' · '||d.name label FROM subjects s JOIN degrees d ON d.id=s.degree ORDER BY s.id").all();
  const people=()=>query('SELECT data FROM applicants').all().map(r=>JSON.parse(r.data));
  function updateAreas(role,convert){
    const update=query('UPDATE users SET areas=? WHERE email=?');
    for(const u of accounts.list().filter(u=>u.role===role)){
      update.run(JSON.stringify([...new Set(convert(u))]),u.email);
    }
  }
  if(!query("SELECT 1 FROM sqlite_master WHERE type='table' AND name='degrees'").get()){
    transaction(()=>{
      db.exec([
        'CREATE TABLE degrees(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE, initials TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1)',
        'CREATE TABLE subjects(id INTEGER PRIMARY KEY,degree INTEGER NOT NULL REFERENCES degrees(id),name TEXT NOT NULL,code TEXT NOT NULL,description TEXT NOT NULL,original TEXT,mode TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(degree,name))',
        'CREATE TABLE enrollment(subject INTEGER REFERENCES subjects(id),email TEXT REFERENCES users(email) ON UPDATE CASCADE,PRIMARY KEY(subject,email))'
      ].join(';'));
      for(const p of programs){
        const id=query('INSERT INTO degrees(name,initials) VALUES(?,?)').run(p.name,p.initials).lastInsertRowid;
        for(const c of studentCourses) query("INSERT INTO subjects(degree,name,code,description,original,mode) VALUES(?,?,?,'',?,'legacy')").run(id,c.name,c.code,c.name);
      }
      const all=subjects();
      updateAreas('Tutor',u=>all.filter(c=>u.areas.includes(c.name)).map(c=>c.label));
      const students=people();
      for(const {data} of query('SELECT data FROM activities').all()){
        const item=JSON.parse(data);
        const degree=students.find(p=>p.name===item.recipient)?.program;
        const subject=all.find(c=>c.program===degree && c.name===item.course);
        if(subject) query('UPDATE activities SET data=? WHERE id=?').run(JSON.stringify({...item,subjectId:subject.id}),item.id);
      }
    });
  }
  function context(req){
    const users=accounts.list(), students=people();
    const byEmail=new Map(users.map(u=>[u.email,u]));
    const links=query('SELECT * FROM enrollment').all();
    const courses=subjects().map((c,i)=>{
      const teachers=users.filter(u=>u.role==='Tutor' && u.areas.includes(c.label));
      const enrolled=students.filter(p=>p.program===c.program && (!p.callId||query("SELECT 1 FROM curriculum WHERE call=? AND subject=?").get(p.callId,c.id)) && (c.mode==='manual'?links.some(l=>l.subject===c.id&&l.email===p.email):!p.excludedSubjects?.includes(c.id)));
      const members=enrolled.filter(p=>req.user.role!=='Tutor'||c.mode!=='legacy'||p.tutor===req.user.name);
      return {...c,theme:['sand','berry','plum','olive'][i%4],
        teachers:teachers.map(t=>t.name),
        ...(req.student?{}:{members:members.map(p=>p.name),recipients:members.filter(p=>byEmail.get(p.email)?.active).map(p=>p.name)}),
        allowed:req.admin || (req.student ? enrolled.some(p=>p.name===req.user.name) : req.manager ? req.user.areas.includes(c.program) : teachers.some(t=>t.email===req.user.email))
      };
    }).filter(c=>c.allowed);
    const catalog=degrees().filter(d=>req.admin || (req.user.role==='Coordinadora' ? req.user.areas.includes(d.name) : courses.some(c=>c.degree===d.id)))
      .map((d,i)=>({...d,color:['purple','green','orange','blue'][i%4]}));
    return {courses,programs:catalog};
  }
  function unique(name,rows,id){
    check(!name.includes(' · ') && !rows.some(r=>r.id!==id && r.name.toLowerCase()===name.toLowerCase()),'Usa un nombre único sin el separador « · ».',409);
  }
  function saveDegree(data){
    const {id}=data;
    const old=degrees().find(d=>d.id===id);
    check(!id||old,'Maestría inexistente.',404);
    const name=field(data.name,100),initials=field(data.initials,12);
    unique(name,degrees(),id);
    if(!old) return query('INSERT INTO degrees(name,initials) VALUES(?,?)').run(name,initials);
    const before=subjects().filter(c=>c.degree===id);
    query('UPDATE degrees SET name=?,initials=? WHERE id=?').run(name,initials,id);
    if(old.name===name) return;
    for(const table of ['applicants','tasks']){
      query("UPDATE "+table+" SET data=json_set(data,'$.program',?) WHERE json_extract(data,'$.program')=?").run(name,old.name);
    }
    updateAreas('Coordinadora',u=>u.areas.map(a=>a===old.name?name:a));
    updateAreas('Tutor',u=>u.areas.map(a=>{
      const course=before.find(c=>c.label===a);
      return course?course.name+' · '+name:a;
    }));
  }
  function saveSubject(data){
    const {id,degree,teachers,students,mode}=data;
    const old=subjects().find(c=>c.id===id);
    const program=degrees().find(p=>p.id===degree);
    check(program?.active && (!id||old?.degree===degree),'Selecciona una maestría activa.',400);
    const name=field(data.name,100),code=field(data.code,24);
    unique(name,subjects().filter(s=>s.degree===degree),id);
    const description=String(data.description||'').trim();
    check(description.length<=1200 && (['all','manual'].includes(mode)||mode==='legacy'&&old?.mode==='legacy'),'Revisa los datos de la materia.',400);
    const users=accounts.list();
    check(Array.isArray(teachers)&&teachers.every(n=>users.some(u=>u.name===n&&u.role==='Tutor'&&(u.active||u.areas.includes(old?.label)))),'Selecciona profesores válidos.',400);
    const roster=people().filter(p=>p.program===program.name);
    check(Array.isArray(students)&&students.every(n=>roster.some(p=>p.name===n)),'Solo puedes matricular estudiantes de esta maestría.',400);
    let subject=id;
    if(old){
      query('UPDATE subjects SET name=?,code=?,description=?,mode=? WHERE id=?').run(name,code,description,mode,id);
      query("UPDATE activities SET data=json_set(data,'$.course',?) WHERE json_extract(data,'$.subjectId')=?").run(name,id);
    } else subject=query('INSERT INTO subjects(name,code,description,mode,degree) VALUES(?,?,?,?,?)').run(name,code,description,mode,degree).lastInsertRowid;
    const label=name+' · '+program.name;
    updateAreas('Tutor',u=>[...u.areas.filter(a=>a!==old?.label),...(teachers.includes(u.name)?[label]:[])]);
    query('DELETE FROM enrollment WHERE subject=?').run(subject);
    if(mode==='manual') for(const p of roster.filter(p=>students.includes(p.name))){
      query('INSERT INTO enrollment VALUES(?,?)').run(subject,p.email);
    }
  }
  function transfer(data){
    const degree=degrees().find(d=>d.id===data.degree && d.active);
    const selected=people().filter(p=>data.students?.includes(p.name));
    check(degree && Array.isArray(data.students) && selected.length && selected.length===data.students.length,'Verifica los estudiantes seleccionados.',400);
    for(const p of selected){
      if(p.program===degree.name) continue;
      query('DELETE FROM enrollment WHERE email=?').run(p.email);
      query("UPDATE applicants SET data=json_set(json_remove(data,'$.callId','$.excludedSubjects'),'$.program',?) WHERE name=?").run(degree.name,p.name);
      query("UPDATE tasks SET data=json_set(data,'$.program',?) WHERE json_extract(data,'$.applicant')=?").run(degree.name,p.name);
    }
  }
  app.post('/api/catalog',(req,res)=>{
    check(req.manager);
    const {action,data}=req.body;
    check(data && typeof data==='object','Faltan datos.',400);
    transaction(()=>{
      if(!req.admin){
        const target=action==='subject'?data.degree:action==='subjects'?subjects().find(c=>c.id===data.id)?.degree:data.id;
        check(action!=='transfer' && ((action==='degree'&&!data.id)||degrees().some(d=>d.id===target&&req.user.areas.includes(d.name))));
      }
      if(action==='degree'){
        saveDegree(data);
        if(!req.admin&&!data.id)query("UPDATE users SET areas=json_insert(areas,'$[#]',?) WHERE email=?").run(data.name.trim(),req.user.email);
        return;
      }
      if(action==='subject') return saveSubject(data);
      if(action==='transfer') return transfer(data);
      check(['degrees','subjects'].includes(action)&&typeof data.active==='boolean','Acción inválida.',400);
      if(['subjects','degrees'].includes(action)&&!data.active){
        const today=new Date(Date.now()-18000000).toISOString().slice(0,10);
        const enrolledCall=action==='subjects'
          ?query('SELECT 1 FROM curriculum r JOIN calls c ON c.id=r.call JOIN degrees d ON d.id=c.degree WHERE r.subject=? AND c.start<=? AND c.end>=? AND d.active LIMIT 1').get(data.id,today,today)
          :query('SELECT 1 FROM calls c JOIN curriculum r ON r.call=c.id WHERE c.degree=? AND c.start<=? AND c.end>=? LIMIT 1').get(data.id,today,today);
        check(!enrolledCall,action==='subjects'
          ?'No se puede archivar una materia incluida en una convocatoria abierta. Cierra primero la convocatoria.'
          :'No se puede archivar una maestría con convocatorias abiertas. Ciérralas primero.',409);
      }
      check(query('UPDATE '+action+' SET active=? WHERE id=?').run(Number(data.active),data.id).changes,'No se encontró el registro.',404);
    });
    res.json({ok:true});
  });
  return {context};
}
