import {scanDeadlines,deliver} from './communications.mjs';
import {AsyncLocalStorage} from 'node:async_hooks';
import {randomUUID} from 'node:crypto';
import nodemailer from 'nodemailer';
import {rateLimit} from 'express-rate-limit';
import {report} from './reports.mjs';

const iso=()=>new Date().toISOString();
export const day=(now=Date.now())=>new Date(now-18000000).toISOString().slice(0,10);
const days=(a,b)=>Math.round((Date.parse(a)-Date.parse(b))/86400000);
const local=new AsyncLocalStorage();
export function installTracking({outlook,db,app,query,check,field,transaction,publicRouter,accounts,scope,campusState,upload,storeFile}){
  db.exec(`
    CREATE TABLE IF NOT EXISTS reminder_scan(id INTEGER PRIMARY KEY, scanned TEXT);
    CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY,degree INTEGER REFERENCES degrees(id),title TEXT,start TEXT,end TEXT,minimum REAL,requirements TEXT,tutor TEXT);
    CREATE TABLE IF NOT EXISTS curriculum(call INTEGER REFERENCES calls(id),subject INTEGER REFERENCES subjects(id),minimum REAL,requirements TEXT,PRIMARY KEY(call,subject));
    CREATE TABLE IF NOT EXISTS contacts(id INTEGER PRIMARY KEY,email TEXT REFERENCES users(email) ON UPDATE CASCADE,created TEXT,actor TEXT,data TEXT);
    CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,created TEXT,actor TEXT,person TEXT,action TEXT,detail TEXT);
    CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY,code TEXT UNIQUE,email TEXT,body TEXT,created TEXT,sent TEXT,error TEXT,attempt TEXT);
    CREATE TABLE IF NOT EXISTS preferences(id INTEGER PRIMARY KEY,inactive INTEGER,near INTEGER,low INTEGER);
    INSERT OR IGNORE INTO preferences VALUES(1,14,5,50);
  `);
  db.function('operator',()=>local.getStore()?.actor||'Sistema');
  const log=(person,action,detail='')=>query('INSERT INTO events(created,actor,person,action,detail) VALUES(?,?,?,?,?)').run(iso(),local.getStore()?.actor||'Sistema',person||'',action,String(detail));
  const queue=(key,email,body)=>query('INSERT OR IGNORE INTO outbox(code,email,body,created) VALUES(?,?,?,?)').run(key,email,body,iso());
  const prefs=()=>query('SELECT * FROM preferences').get();
  const calls=()=>query('SELECT c.*,d.name program,d.active FROM calls c JOIN degrees d ON d.id=c.degree ORDER BY c.id DESC').all().map(c=>({...c,subjects:query('SELECT * FROM curriculum WHERE call=?').all(c.id)}));
  const open=()=>calls().filter(c=>c.active&&c.start<=day()&&day()<=c.end
    &&accounts.staff().some(t=>t.name===c.tutor&&t.role==='Tutor')
    &&c.subjects.length&&c.subjects.every(row=>query('SELECT 1 FROM subjects WHERE id=? AND active=1').get(row.subject)));
  const person=name=>JSON.parse(query('SELECT data FROM applicants WHERE name=?').get(name)?.data||'{}');
  const save=p=>query('UPDATE applicants SET data=? WHERE name=?').run(JSON.stringify(p),p.name);
  // Temporary triggers live on the campus connection; no secrets or file bytes in the journal.
  db.exec(`
    CREATE TEMP TRIGGER created AFTER INSERT ON applicants BEGIN
      INSERT INTO events(created,actor,person,action,detail) VALUES(strftime('%FT%fZ','now'),operator(),NEW.name,'Registro',json_extract(NEW.data,'$.program'));
      INSERT INTO outbox(code,email,body,created) VALUES('registro:'||hex(randomblob(16)),json_extract(NEW.data,'$.email'),'Registro completado en Posgrados UIDE',strftime('%FT%fZ','now'));
    END;
    CREATE TEMP TRIGGER studentMoved AFTER UPDATE ON applicants WHEN json_extract(NEW.data,'$.program')<>json_extract(OLD.data,'$.program') BEGIN
      INSERT INTO events(created,actor,person,action,detail) VALUES(strftime('%FT%fZ','now'),operator(),NEW.name,'Cambio de programa',json_extract(NEW.data,'$.program'));
    END;
    CREATE TEMP TRIGGER activityState AFTER UPDATE ON activities WHEN json_extract(NEW.data,'$.status')<>json_extract(OLD.data,'$.status') BEGIN
      INSERT INTO events(created,actor,person,action,detail) VALUES(strftime('%FT%fZ','now'),operator(),NEW.recipient,'Cambio de estado',json_extract(OLD.data,'$.status')||' → '||json_extract(NEW.data,'$.status')||' · '||NEW.id);
    END;
    CREATE TEMP TRIGGER activityAdded AFTER INSERT ON activities BEGIN
      INSERT INTO events(created,actor,person,action,detail) VALUES(strftime('%FT%fZ','now'),operator(),NEW.recipient,'Actividad asignada',json_extract(NEW.data,'$.title')||' · '||NEW.id);
    END;
  `);
  const actor=(req,res,next)=>local.run({actor:req.user?.email||'Registro público'},()=>{
    if(req.method==='POST')res.on('finish',()=>tick().catch(e=>console.error(e.message)));
    res.on('finish',()=>{if(req.method==='POST'&&res.statusCode<300&&['/api/catalog','/api/users','/api/tasks','/api/password','/api/logout','/api/applicants'].includes(req.originalUrl)){
      const b=req.body||{};
      query('INSERT INTO events(created,actor,person,action,detail) VALUES(?,?,?,?,?)').run(iso(),req.user.email,'',req.originalUrl+' '+(b.action||''),String(b.email||b.data?.name||b.data?.id||b.id||''));
    }});
    next();
  });

  function enroll(p,c){
    check(c,'La convocatoria no está abierta.',400);
    check(accounts.staff().some(t=>t.name===c.tutor&&t.role==='Tutor'),'La convocatoria necesita un tutor activo.',400);
    check(p.callId!==c.id,'Ya estás inscrito.',409);
    if(p.callId)check(!open().some(row=>row.id===p.callId),'Ya tienes una inscripción vigente.',409);
    const registeredAt=iso();
    if(p.program!==c.program) query('DELETE FROM enrollment WHERE email=?').run(p.email);
    Object.assign(p,{excludedSubjects:[],program:c.program,tutor:c.tutor,callId:c.id,registeredAt,lastActivity:registeredAt});
    save(p);
    log(p.name,'Inscripción',c.program+' · '+c.title);
    queue('inscripcion:'+p.email+':'+c.id,p.email,'Inscripción confirmada en '+c.program+' · '+c.title);
  }
  publicRouter.get('/calls',(req,res)=>res.json(open().map(({id,title,program,start,end,requirements,minimum})=>({id,title,program,start,end,requirements,minimum}))));
  publicRouter.post('/register',rateLimit({limit:8,windowMs:60000}),actor,(req,res)=>{
    const c=open().find(x=>x.id===Number(req.body.callId));
    check(c,'Elige una convocatoria abierta.',400);
    transaction(()=>{
      const {email,name,password}=req.body;
      local.getStore().actor=field(email,120).toLowerCase();
      accounts.create({email,name,password,role:'Postulante',program:c.program,tutor:c.tutor});
      enroll(person(name.trim()),c);
    });
    res.json({ok:true});
  });
  app.post('/api/profile',(req,res)=>{
    check(req.student);
    transaction(()=>{
      const p=person(req.user.name);
      if(req.body.callId)enroll(p,open().find(x=>x.id===Number(req.body.callId)));
      else{
        for(const key of ['phone','city','document','address'])p[key]=field(req.body[key],120);
        p.lastActivity=iso();save(p);log(p.name,'Perfil actualizado');
      }
    });
    res.json({ok:true});
  });
  const number=(v,min,max)=>{const n=Number(v);check(v!==''&&Number.isInteger(n)&&n>=min&&n<=max,'Valor numérico fuera de rango.',400);return n;};
  app.post('/api/settings',(req,res)=>{
    check(req.admin);
    const {inactive,near,low}=req.body;
    query('UPDATE preferences SET inactive=?,near=?,low=?').run(number(inactive,1,365),number(near,1,90),number(low,1,100));
    log('','Configuración de riesgo',JSON.stringify({inactive,near,low}));res.json({ok:true});
  });
  app.post('/api/calls',(req,res)=>{
    check(req.manager);
    const b=req.body, degree=Number(b.degree),id=Number(b.id||0);
    const d=req.catalog.programs.find(d=>d.id===degree&&d.active);
    check(d&&(!id||calls().some(c=>c.id===id&&c.degree===degree)));
    check([b.start,b.end].every(v=>/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v))&&b.start<=b.end,'Verifica el inicio y cierre.',400);
    check(accounts.staff().some(t=>t.name===b.tutor&&t.role==='Tutor')&&Array.isArray(b.subjects)&&b.subjects.length,'Selecciona tutor y cursos.',400);
    transaction(()=>{
      const values=[field(b.title,100),b.start,b.end,number(b.minimum,0,100),field(b.requirements,800),b.tutor,degree];
      let key=id;
      if(id&&open().some(c=>c.id===id)&&query("SELECT 1 FROM applicants WHERE json_extract(data,'$.callId')=? LIMIT 1").get(id)){
        const old=query('SELECT minimum,requirements FROM calls WHERE id=?').get(id);
        const previous=query('SELECT subject,minimum,requirements FROM curriculum WHERE call=? ORDER BY subject').all(id);
        const next=b.subjects.map(row=>({subject:Number(row.subject),minimum:Number(row.minimum),requirements:String(row.requirements||'').trim()})).sort((a,b)=>a.subject-b.subject);
        check(Number(b.minimum)===old.minimum&&b.requirements===old.requirements
          &&JSON.stringify(previous)===JSON.stringify(next),
          'Esta convocatoria ya tiene inscritos. Para cambiar requisitos o notas mínimas, cierra la convocatoria y crea una nueva.',409);
      }
      if(id)query('UPDATE calls SET title=?,start=?,end=?,minimum=?,requirements=?,tutor=?,degree=? WHERE id=?').run(...values,id);
      else key=query('INSERT INTO calls(title,start,end,minimum,requirements,tutor,degree) VALUES(?,?,?,?,?,?,?)').run(...values).lastInsertRowid;
      query('DELETE FROM curriculum WHERE call=?').run(key);
      for(const row of b.subjects){
        check(req.catalog.courses.some(c=>c.degree===degree&&c.id===row.subject&&c.active));
        query('INSERT INTO curriculum VALUES(?,?,?,?)').run(key,row.subject,number(row.minimum,0,100),field(row.requirements,800));
      }
      log('',id?'Convocatoria actualizada':'Convocatoria creada',key+' · '+d.name+' · '+b.title);
    });
    res.json({ok:true});
  });
  const contacts=email=>query('SELECT * FROM contacts WHERE email=? ORDER BY id DESC').all(email).map(({data,...r})=>({...r,...JSON.parse(data)}));
  app.post('/api/contacts',upload,(req,res)=>{
    const b=req.body,p=scope(req).find(x=>x.email===b.email);
    check(!req.student&&p);
    check(['Llamada telefónica','Correo electrónico','WhatsApp','Videoconferencia','Reunión presencial'].includes(b.channel)&&['Abierto','Sin respuesta','En seguimiento','Cerrado'].includes(b.status),'Medio o estado inválido.',400);
    transaction(()=>{
      const data={file:storeFile(req.file),response:String(b.response||'').slice(0,1200)};
      for(const key of ['channel','action','result','notes','commitments','recommendations','next','status'])data[key]=field(b[key],1200);
      const id=query('INSERT INTO contacts(email,created,actor,data) VALUES(?,?,?,?)').run(p.email,iso(),req.user.name,JSON.stringify(data)).lastInsertRowid;
      log(p.name,'Seguimiento #'+id,[data.channel,data.result,data.status,data.notes,data.commitments].join(' · '));
    });
    res.json({ok:true});
  });
  app.post('/api/response',(req,res)=>{
    check(req.student);
    const row=contacts(req.user.email).find(r=>r.id===req.body.id);
    check(row&&!row.studentReply);
    const response=field(req.body.response,1200);
    transaction(()=>{
      query("UPDATE contacts SET data=json_set(data,'$.studentReply',?,'$.replyAt',?) WHERE id=?").run(response,iso(),row.id);
      const p=person(req.user.name);p.lastActivity=iso();save(p);
      log(p.name,'Respuesta al seguimiento #'+row.id,response);
    });
    res.json({ok:true});
  });
  function enrich(req,state){
    const limits=prefs(),all=calls();
    for(const p of state.applicants){
      const c=all.find(c=>c.id===p.callId&&c.program===p.program);
      const work=state.deliverables.filter(a=>a.recipient===p.name&&(c?a.callId===c.id:!a.closed));
      const pending=work.filter(a=>!a.submittedAt||a.decision==='Rechazada');
      p.contacts=contacts(p.email);
      p.timeline=query('SELECT * FROM events WHERE person=? ORDER BY id DESC').all(p.name);
      p.days=pending.length?Math.min(...pending.map(a=>days(a.dueDate,day()))):null;
      p.courses=state.courses.filter(s=>s.active&&s.degreeActive&&(req.student||s.members.includes(p.name))).map(s=>s.name);
      p.call=c?.title;
      const score=rows=>rows.length?rows.reduce((n,a)=>n+(a.grade||0)*(a.weight||1),0)/rows.reduce((n,a)=>n+(a.weight||1),0):0;
      p.score=Number(score(work).toFixed(2));
      p.progress=work.length?Math.round(100*work.filter(a=>a.submittedAt).length/work.length):0;
      p.due=pending.map(a=>a.dueDate).sort()[0]||(work.length?'Completado':'Por definir');
      const last=p.lastActivity||p.registeredAt;
      const high=(p.days!=null&&p.days<0)||(last&&days(day(),last.slice(0,10))>=limits.inactive)||(p.contacts[0]?.status==='Sin respuesta'&&!p.contacts[0].studentReply&&!p.contacts[0].response);
      const inactiveDays=last?days(day(),last.slice(0,10)):0;
      const unanswered=p.contacts[0]?.status==='Sin respuesta'&&!p.contacts[0].studentReply&&!p.contacts[0].response;
      const riskReasons=[];
      if(p.days!=null&&p.days<0)riskReasons.push('Actividad vencida hace '+Math.abs(p.days)+' día(s)');
      if(last&&inactiveDays>=limits.inactive)riskReasons.push('Sin actividad registrada durante '+inactiveDays+' días');
      if(unanswered)riskReasons.push('Último contacto sin respuesta');
      if(!high&&pending.length)riskReasons.push(pending.length+' actividad(es) pendiente(s)');
      if(!high&&p.progress<limits.low)riskReasons.push('Avance inferior al umbral configurado ('+limits.low+'%)');
      const approved=work.length&&work.every(a=>a.decision==='Aprobada')&&score(work)>=(c?.minimum??70)&&(!c||c.subjects.every(s=>{
        const list=work.filter(a=>a.subjectId===s.subject);return list.length&&score(list)>=s.minimum;
      }));
      p.risk=approved?'Bajo':high?'Alto':pending.length||p.progress<limits.low?'Medio':'Bajo';
      p.riskReasons=approved?[]:riskReasons;
      p.status=approved?'Aprobado':high?'Requiere atención':pending.length||!work.length?'En curso':'En revisión';
      p.alert=p.days!==null&&p.days<=limits.near;
    }
    const mail=req.admin?query('SELECT * FROM outbox ORDER BY id DESC LIMIT 100').all().map(row=>row.code.startsWith('invite:')
      ?{...row,body:'Invitación de activación · enlace protegido'}:row):[];
    return {...state,limits,openCalls:req.student?open():[],calls:req.student?all.filter(c=>c.id===state.applicants[0]?.callId||open().some(x=>x.id===c.id)):all.filter(c=>state.programs.some(d=>d.id===c.degree)),audit:req.admin?query('SELECT * FROM events ORDER BY id DESC LIMIT 250').all():[],mail,smtp:outlook?'Outlook conectado':process.env.SMTP_HOST?'SMTP configurado':'Sin conexión de correo'};
  }
  app.get('/api/report/:type/:format',async(req,res)=>{
    const state=campusState(req);
    check(!req.student||req.params.type==='individual');
    const rows=state.applicants.filter(p=>!req.query.email||p.email===req.query.email);
    check(rows.length);
    await report(req,res,state,rows,check);log('','Reporte generado',req.path);
  });
  function evidence(item,action){
    const p=person(item.recipient);
    if(action==='Entrega'||action==='Borrador'){p.lastActivity=iso();save(p);}
    log(item.recipient,action,item.title+' · '+item.id+(item.grade!=null?' · '+item.decision+' · '+item.grade+'/100':'')+' · '+(item.feedback||''));
    if(action!=='Borrador')queue(action+':'+item.id+':'+item.submittedAtISO,p.email,action+' · '+item.title);
  }
  const startId=outlook?query('SELECT coalesce(max(id),0) id FROM outbox').get().id:0;
  const transport=outlook || (process.env.SMTP_HOST?nodemailer.createTransport({host:process.env.SMTP_HOST,port:Number(process.env.SMTP_PORT||587),secure:process.env.SMTP_PORT==='465',requireTLS:process.env.SMTP_HOST!=='127.0.0.1',auth:process.env.SMTP_USER?{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}:undefined}):null);
  let running=false,again=false;
  async function tick(){
    transaction(()=>scanDeadlines(query,day(),queue));
    if(!transport)return;
    if(running){again=true;return;}
    running=true;
    try{
      const external=outlook||!['127.0.0.1','localhost'].includes(process.env.SMTP_HOST);
      const pending=query(`SELECT * FROM outbox WHERE sent IS NULL AND id>?
        AND (error IS NULL OR error LIKE 'Reintentar%')
        AND (attempt IS NULL OR attempt<=datetime('now','-10 minutes')) ORDER BY id LIMIT 50`).all(startId);
      for(const row of pending){
        if(external && (row.email.endsWith('@uide-demo.ec') || ['mateo.ruiz@email.com','valentina.cruz@email.com','diego.paredes@email.com','camila.ortega@email.com'].includes(row.email))){
          query("UPDATE outbox SET error='Omitido · demostración' WHERE id=? AND attempt IS NULL").run(row.id);
          continue;
        }
        await deliver(query,transport,row,day(),process.env.SMTP_FROM||process.env.SMTP_USER);
      }
    }finally{running=false;if(again){again=false;setImmediate(()=>tick().catch(e=>console.error(e.message)));}}
  }
  if(!process.argv.includes('--init')){
    const run=()=>tick().catch(e=>console.error(e.message));
    if(!process.argv.includes('--test-on-demand')) setInterval(run,60000).unref();
    run();

  }
  return {enrich,evidence,contacts,log,tick,actor};
}
