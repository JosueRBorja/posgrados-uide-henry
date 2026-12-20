import {createHash,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {rateLimit} from 'express-rate-limit';
import {studentCourses,programs} from './seed.mjs';

const courses=studentCourses.map(c=>c.name);
const degrees=programs.map(p=>p.name);
const roles=['Postulante','Tutor','Coordinadora','Administrador'];

export function installAccounts({app,db,query,account,transaction,check,field,publicRouter}) {
  // Preserve existing access when upgrading an earlier campus database.
  if(!query('PRAGMA table_info(users)').all().some(col=>col.name==='areas')){
    transaction(()=>{
      db.exec("ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1; ALTER TABLE users ADD COLUMN areas TEXT NOT NULL DEFAULT '[]'");
      const set=query('UPDATE users SET areas=? WHERE role=?');
      set.run(JSON.stringify(courses),'Tutor');
      set.run(JSON.stringify(degrees),'Coordinadora');
    });
  }
  if(!query('PRAGMA table_info(users)').all().some(col=>col.name==='activation_hash')){
    db.exec('ALTER TABLE users ADD COLUMN activation_hash TEXT; ALTER TABLE users ADD COLUMN activation_expires INTEGER');
  }
  const list=()=>query('SELECT name,email,role,initials,active,areas,activation_hash FROM users ORDER BY rowid DESC').all()
    .map(u=>({...u,areas:JSON.parse(u.areas),active:!!u.active,activationPending:!!u.activation_hash}));
  const staff=()=>list().filter(u=>u.active && ['Tutor','Coordinadora'].includes(u.role))
    .map(({name,role})=>({name,role}));
  const revoke=email=>query('DELETE FROM sessions WHERE email=?').run(email);
  function password(value){
    const key=field(value,128);
    check(key.length>=12,'Usa una clave de al menos 12 caracteres.',400);
    return key;
  }
  function profile(data,old) {
    const name=field(data?.name,80),email=field(data.email,120).toLowerCase();
    const role=data.role;
    check(roles.includes(role) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Revisa el rol y el correo.',400);
    const users=list();
    check(!users.some(u=>u.email!==old?.email && (u.email===email || u.name.toLowerCase()===name.toLowerCase())),'Ya existe otra cuenta con ese nombre o correo.',409);
    const courses=query("SELECT s.name||' · '||d.name label FROM subjects s JOIN degrees d ON d.id=s.degree WHERE (s.active AND d.active) OR (? AND 1)").all(old?1:0).map(c=>c.label);
    const degrees=query("SELECT name FROM degrees WHERE active OR ?").all(old?1:0).map(d=>d.name);
    const options=role==='Tutor'?courses:role==='Coordinadora'?degrees:[];
    const areas=options.filter(x=>Array.isArray(data.areas) && data.areas.includes(x));
    check(areas.length===(data.areas?.length||0) && (role!=='Coordinadora'||areas.length),'Verifica la asignación de materias o maestrías.',400);
    const initials=name.split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
    const user={name,email,role,initials,areas};
    if(role==='Postulante'){
      const {program,tutor}=data;
      check(query("SELECT 1 FROM degrees WHERE name=? AND (active=1 OR name=(SELECT json_extract(data,'$.program') FROM applicants WHERE name=?))").get(program,old?.name||''),'La maestría no existe.',400);
      check(users.some(u=>u.active && u.name===tutor && u.role==='Tutor' && u.email!==old?.email),'Selecciona un profesor activo.',400);
      user.person={name,email,program,tutor,initials,color:'lilac'};
    }
    return user;
  }
  function enrollStudent(user, selection) {
    if (!user.person || selection === undefined) return;
    const {program,email,name}=user.person;
    const available=query(`SELECT s.id,s.mode FROM subjects s JOIN degrees d ON d.id=s.degree
      WHERE s.active AND d.active AND d.name=?`).all(program);
    const selected=new Set(Array.isArray(selection)?selection:[]);
    check(Array.isArray(selection) && selection.length===selected.size &&
      available.filter(s=>selected.has(s.id)).length===selected.size,
      'Selecciona materias activas de la maestría elegida.',400);
    const {callId}=JSON.parse(query('SELECT data FROM applicants WHERE name=?').get(name).data);
    if(callId){
      const required=query('SELECT subject FROM curriculum WHERE call=?').all(callId);
      const eligible=available.filter(s=>required.some(r=>r.subject===s.id));
      check(eligible.length===selected.size && eligible.every(s=>selected.has(s.id)),
        'La matrícula debe coincidir con las materias de la convocatoria.',400);
    }
    const excluded=[];
    for(const subject of available){
      if(subject.mode==='manual'){
        if(selected.has(subject.id)) query('INSERT OR IGNORE INTO enrollment(subject,email) VALUES(?,?)').run(subject.id,email);
        else query('DELETE FROM enrollment WHERE subject=? AND email=?').run(subject.id,email);
      }else if(!selected.has(subject.id)) excluded.push(subject.id);
    }
    query("UPDATE applicants SET data=json_set(data,'$.excludedSubjects',json(?)) WHERE name=?")
      .run(JSON.stringify(excluded),name);
  }

  function create(data){
    const u=profile(data);
    account(u,password(data.password));
    query('UPDATE users SET areas=? WHERE email=?').run(JSON.stringify(u.areas),u.email);
    if(u.person) query('INSERT INTO applicants VALUES(?,?)').run(u.name,JSON.stringify({...u.person,registeredAt:new Date().toISOString()}));
    enrollStudent(u,data.subjectIds);
  }
  function invite(user,origin){
    check(typeof origin==='string'&&origin.startsWith('https://'),'No se pudo preparar el enlace de activación.',400);
    const token=randomBytes(24).toString('base64url');
    const expires=Date.now()+86400000;
    const url=new URL('/',origin);
    url.searchParams.set('activation',token);
    query('UPDATE users SET activation_hash=?,activation_expires=? WHERE email=?')
      .run(createHash('sha256').update(token).digest('hex'),expires,user.email);
    query('INSERT INTO outbox(code,email,body,created) VALUES(?,?,?,?)')
      .run('invite:'+user.email+':'+expires,user.email,'Activa tu cuenta de Posgrados UIDE en las próximas 24 horas: '+url.toString(),new Date().toISOString());
  }
  function createInvitedStudent(data,origin){
    const u=profile({...data,role:'Postulante'});
    account(u,randomBytes(32).toString('base64url'));
    query('UPDATE users SET areas=? WHERE email=?').run(JSON.stringify(u.areas),u.email);
    query('INSERT INTO applicants VALUES(?,?)').run(u.name,JSON.stringify({...u.person,registeredAt:new Date().toISOString()}));
    invite(u,origin);
  }
  publicRouter.post('/activate',rateLimit({windowMs:60000,limit:8}), (req,res)=>{
    const token=field(req.body?.token,128);
    const candidate=createHash('sha256').update(token).digest('hex');
    const user=query('SELECT * FROM users WHERE activation_hash=?').get(candidate);
    check(user?.active&&user.activation_hash&&user.activation_expires>Date.now()
      &&user.activation_hash.length===candidate.length
      &&timingSafeEqual(Buffer.from(candidate,'hex'),Buffer.from(user.activation_hash,'hex')),
      'El enlace de activación no es válido o ya venció.',400);
    const key=password(req.body.password),salt=randomBytes(16).toString('hex');
    transaction(()=>{
      query('UPDATE users SET salt=?,hash=?,activation_hash=NULL,activation_expires=NULL WHERE email=?')
        .run(salt,scryptSync(key,salt,64),user.email);
      query("INSERT INTO events(created,actor,person,action,detail) VALUES(?,?,?,'Cuenta activada','Contraseña definida por el usuario')")
        .run(new Date().toISOString(),user.email,user.name);
    });
    res.json({ok:true});
  });
  function get(email){
    const user=list().find(u=>u.email===email);
    check(user,'La cuenta ya no existe. Actualiza la lista.',404);
    return user;
  }
  function edit(old,data){
    const u=profile(data,old);
    if(old.activationPending)check(u.email===old.email&&u.role===old.role,
      'La persona debe activar su cuenta antes de cambiar el correo o el rol.',409);
    const renamed=u.name!==old.name;
    if(old.role!==u.role){
      query('DELETE FROM faculty_owner WHERE teacher=? OR coordinator=?').run(old.email,old.email);
      const linked=query("SELECT 1 FROM applicants WHERE json_extract(data,'$.tutor')=? UNION ALL SELECT 1 FROM activities WHERE recipient=? OR json_extract(data,'$.instructor')=? UNION ALL SELECT 1 FROM tasks WHERE json_extract(data,'$.applicant')=? OR json_extract(data,'$.assignee')=?").get(...Array(5).fill(old.name));
      check(!linked,'Esta cuenta tiene estudiantes, actividades o seguimientos vinculados. Conserva su rol o desactiva la cuenta.',409);
      if(old.role==='Postulante') query('DELETE FROM applicants WHERE name=?').run(old.name);
    }
    // Legacy references use names. Rename all keys within one deferred transaction.
    db.exec('PRAGMA defer_foreign_keys=ON');
    if(old.role==='Postulante' && (!u.person || query("SELECT json_extract(data,'$.program') program FROM applicants WHERE name=?").get(old.name)?.program!==u.person.program)){
      query('DELETE FROM enrollment WHERE email=?').run(old.email);
      if(u.person) Object.assign(u.person,{callId:null,excludedSubjects:[]});
    }
    revoke(old.email);
    query('UPDATE users SET email=?,name=?,role=?,initials=?,areas=? WHERE email=?')
      .run(u.email,u.name,u.role,u.initials,JSON.stringify(u.areas),old.email);
    if(u.person){
      if(old.role==='Postulante') query('UPDATE applicants SET name=?,data=json_patch(data,?) WHERE name=?').run(u.name,JSON.stringify(u.person),old.name);
      else query('INSERT INTO applicants VALUES(?,?)').run(u.name,JSON.stringify(u.person));
    }
    enrollStudent(u,data.subjectIds);
    if(renamed){
      query('UPDATE events SET person=? WHERE person=?').run(u.name,old.name);
      query('UPDATE calls SET tutor=? WHERE tutor=?').run(u.name,old.name);
      query('UPDATE activities SET recipient=? WHERE recipient=?').run(u.name,old.name);
      for(const [table,keys] of [['activities',['recipient','instructor','createdBy','gradedBy']],['applicants',['tutor']],['tasks',['assignee','applicant']]]){
        for(const key of keys) query('UPDATE '+table+' SET data=json_set(data,?,?) WHERE json_extract(data,?)=?').run('$.'+key,u.name,'$.'+key,old.name);
      }
    }
    if(u.person) query("UPDATE tasks SET data=json_set(data,'$.program',?) WHERE json_extract(data,'$.applicant')=?").run(u.person.program,u.name);
  }
  app.post('/api/applicants',(req,res)=>{
    check(req.manager);
    const data=req.body;
    check(req.admin || req.user.areas.includes(data.program));
    transaction(()=>create({...data,role:'Postulante',tutor:data.tutor ?? staff().find(p=>p.role==='Tutor' && p.name==='Mateo Vega')?.name}));
    res.json({ok:true});
  });
  db.exec(`CREATE TABLE IF NOT EXISTS faculty_owner(
    teacher TEXT PRIMARY KEY REFERENCES users(email) ON UPDATE CASCADE,
    coordinator TEXT NOT NULL REFERENCES users(email) ON UPDATE CASCADE)`);

  function facultyScope(req){
    const labels=new Set(query("SELECT s.name||' · '||d.name label,d.name program FROM subjects s JOIN degrees d ON d.id=s.degree")
      .all().filter(c=>req.user.areas.includes(c.program)).map(c=>c.label));
    const owned=new Set(query('SELECT teacher FROM faculty_owner WHERE coordinator=?').all(req.user.email).map(r=>r.teacher));
    const outside=new Set(query("SELECT json_extract(data,'$.tutor') tutor,json_extract(data,'$.program') program FROM applicants")
      .all().filter(r=>!req.user.areas.includes(r.program)).map(r=>r.tutor));
    const faculty=list().filter(u=>u.role==='Tutor'&&(owned.has(u.email)||u.areas.some(a=>labels.has(a))))
      .map(u=>({...u,areas:u.areas.filter(a=>labels.has(a)),
        canManageAccount:owned.has(u.email)&&!outside.has(u.name)&&u.areas.every(a=>labels.has(a))}));
    return {labels,faculty};
  }

  app.post('/api/users',(req,res)=>{
    check(req.manager);
    const {action,email,data}=req.body;
    transaction(()=>{
      if(!req.admin){
        if(action==='import'){
          check(Array.isArray(data)&&data.length>0&&data.every(row=>req.user.areas.includes(row.program)),
            'Solo puedes importar estudiantes de tus maestrías.',403);
        }
        if(data?.role==='Postulante' && ['create','edit'].includes(action)){
          check(req.user.areas.includes(data.program));
          if(action==='create') return create(data);
          const student=get(email);
          check(student.role==='Postulante' && email===data.email && student.name===data.name);
          const original=JSON.parse(query('SELECT data FROM applicants WHERE name=?').get(student.name).data);
          check(req.user.areas.includes(original.program));
          return edit(student,data);
        }
        const {labels,faculty}=facultyScope(req);
        const current=faculty.find(t=>t.email===email);
        check(action==='create'||current);
        if(action==='create'||action==='edit'){
          check(data?.role==='Tutor'&&Array.isArray(data.areas)&&data.areas.every(a=>labels.has(a)));
          if(action==='create'){
            create(data);
            query('INSERT INTO faculty_owner VALUES(?,?)').run(data.email.trim().toLowerCase(),req.user.email);
            return;
          }
          const old=get(email);
          check(current.canManageAccount||(old.email===data.email&&old.name===data.name));
          const retained=old.areas.filter(a=>!labels.has(a));
          const previous=new Set(old.areas);
          const active=new Set(query("SELECT s.name||' · '||d.name label FROM subjects s JOIN degrees d ON d.id=s.degree WHERE s.active AND d.active").all().map(c=>c.label));
          check(data.areas.every(a=>previous.has(a)||active.has(a)));
          return edit(old,{...data,areas:[...retained,...data.areas]});
        }
        check(current.canManageAccount&&['active','reset'].includes(action));
      }
      if(action==='create') return create(data);
      if(action==='import'){
        check(Array.isArray(data) && data.length && data.length<=50,'Importa entre 1 y 50 estudiantes.',400);
        for(const [i,row] of data.entries()){
          try {createInvitedStudent(row,req.get('origin'));}
          catch(error){
            if(error.publicStatus) error.message='Fila '+(i+2)+': '+error.message+' No se guardó ninguna fila.';
            throw error;
          }
        }
        return;
      }
      const old=get(email);
      check(email!==req.user.email,'Usa otra cuenta administradora para modificar tu propio acceso.',409);
      if(action==='edit') return edit(old,data);
      if(action==='invite'){
        check(req.admin&&old.role==='Postulante'&&old.activationPending&&old.active,'Solo puedes reenviar invitaciones pendientes.',403);
        invite(old,req.get('origin'));
        return;
      }
      if(action==='active'){
        check(typeof data.active==='boolean','Estado inválido.',400);
        query('UPDATE users SET active=? WHERE email=?').run(Number(data.active),email);
      } else if(action==='reset'){
        const salt=randomBytes(16).toString('hex');
        query('UPDATE users SET salt=?,hash=? WHERE email=?').run(salt,scryptSync(password(data.password),salt,64),email);
      } else check(false,'Acción desconocida.',400);
      revoke(email);
    });
    res.json({ok:true});
  });
  return {list,staff,create,facultyScope};
}
