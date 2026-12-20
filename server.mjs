import {validDay} from './calendar.mjs';
import {installTracking,day} from './tracking.mjs';
import {answerHenry,suggestDraft} from './henry.mjs';
import {installCatalog} from './catalog.mjs';
import {installAccounts} from './accounts.mjs';
import express from 'express';
import multer from 'multer';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import { DatabaseSync, backup } from 'node:sqlite';
import { randomUUID, randomBytes, scryptSync, timingSafeEqual, createHash, X509Certificate } from 'node:crypto';
import { createServer } from 'node:https';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir, networkInterfaces } from 'node:os';
import selfsigned from 'selfsigned';
import { initialApplicants, demoUsers, initialTasks, studentDeliverables, studentCourses, programs, team } from './seed.mjs';

const root = process.env.UIDE_DATA || join(process.env.LOCALAPPDATA || homedir(), 'PosgradosUIDE');
mkdirSync(root,{recursive:true,mode:0o700});
const backupDir=join(root,'backups');
mkdirSync(backupDir,{recursive:true,mode:0o700});
const db = new DatabaseSync(join(root,'campus.sqlite'));
const query = sql => db.prepare(sql);
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
db.exec([
  'CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY, name TEXT UNIQUE NOT NULL, role TEXT NOT NULL, initials TEXT, salt TEXT, hash BLOB)',
  'CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,email TEXT REFERENCES users(email),expires INTEGER)',
  'CREATE TABLE IF NOT EXISTS applicants(name TEXT PRIMARY KEY REFERENCES users(name),data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS tasks(id TEXT PRIMARY KEY,data TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS activities(id TEXT PRIMARY KEY,recipient TEXT REFERENCES applicants(name),data TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS by_student ON activities(recipient)',
  'CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,name TEXT,body BLOB NOT NULL)'
].join(';'));
function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (err) { db.exec('ROLLBACK'); throw err; }
}
const backupFiles=()=>readdirSync(backupDir)
  .filter(name=>/^campus-\d{4}-\d{2}-\d{2}-\d+-[a-f0-9-]+\.sqlite$/.test(name))
  .map(name=>({name,...statSync(join(backupDir,name))}))
  .sort((a,b)=>b.mtimeMs-a.mtimeMs);
let backupJob;
async function createBackup(){
  if(backupJob)return backupJob;
  const name=`campus-${day()}-${Date.now()}-${randomUUID().slice(0,8)}.sqlite`;
  const target=join(backupDir,name);
  const temporary=target+'.tmp';
  backupJob=(async()=>{
    try{await backup(db,temporary);chmodSync(temporary,0o600);renameSync(temporary,target);return name}
    catch(error){if(existsSync(temporary))unlinkSync(temporary);throw error}
  })();
  try{return await backupJob}finally{backupJob=null}
}
async function automaticBackup(){
  try{
    const today=`campus-${day()}-`;
    if(!backupFiles().some(file=>file.name.startsWith(today)))await createBackup();
    const files=backupFiles();
    for(const file of files.slice(30))unlinkSync(join(backupDir,file.name));
  }catch(error){console.error('No se pudo completar la copia automática:',error.message)}
}
function account({email,name,role,initials}, password) {
  const salt = randomBytes(16).toString('hex');
  query('INSERT INTO users(email,name,role,initials,salt,hash) VALUES(?,?,?,?,?,?)').run(email,name,role,initials,salt,scryptSync(password,salt,64));
}
if (!query('SELECT 1 FROM users LIMIT 1').get()) {
  const credentials = [];
  transaction(() => {
    const users = [...demoUsers,...initialApplicants.slice(1).map(p=>({...p,role:'Postulante'})),
      ...team.filter(p=>p.role==='Tutora').map((p,i)=>({...p,role:'Tutor',email:'tutora'+(i+1)+'@uide-demo.ec',initials:p.name.split(' ').map(x=>x[0]).join('')}))];
    for(const user of users) {
      const password = randomBytes(15).toString('base64url');
      account(user,password);
      credentials.push([user.role,user.email,password].join(' '));
    }
    for (const person of initialApplicants) {
      const email = users.find(u=>u.name===person.name).email;
      query('INSERT INTO applicants VALUES(?,?)').run(person.name,JSON.stringify({...person,email}));
    }
    for (const item of studentDeliverables) query('INSERT INTO activities VALUES(?,?,?)').run(item.id,item.recipient,JSON.stringify(item));
    for (const task of initialTasks) query('INSERT INTO tasks VALUES(?,?)').run(task.id,JSON.stringify(task));
  });
  if(process.argv.includes('--init')) {
    writeFileSync(join(root,'Accesos-iniciales.txt'), 'Posgrados UIDE · Cambia las claves desde el avatar superior.\n\n'+credentials.join('\n'), {mode:0o600,flag:'wx'});
  } else console.log('Accesos iniciales (solo se muestran una vez)\n'+credentials.join('\n'));
}
const app = express();
app.disable('x-powered-by');
const digest = token => createHash('sha256').update(token).digest('hex');
const check = (ok,message='Acceso denegado.',status=403) => {
  if (!ok) throw Object.assign(new Error(message),{publicStatus:status});
};
function field(value,max) {
  check(typeof value==='string' && value.trim() && value.length<=max,'Revisa los campos obligatorios y su longitud.',400);
  return value.trim();
}
const cookie = {secure:true,httpOnly:true,sameSite:'strict',path:'/'};
app.use((req,res,next)=>{
  res.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer'});
  next();
});
app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  if(req.method==='POST') check(req.get('X-Campus')==='1' && req.get('origin')==='https://'+req.get('host'));
  next();
},cookieParser(),express.json({limit:'128kb'}));
const publicRouter=express.Router();
app.use('/api/public',publicRouter);
app.post('/api/login',rateLimit({windowMs:60000,limit:20,skipSuccessfulRequests:true,message:{error:'Espera un minuto antes de volver a intentar.'}}),(req,res)=>{
  const email = field(req.body?.email,120).toLowerCase();
  const password = field(req.body?.password,128);
  const user = query('SELECT * FROM users WHERE email=?').get(email);
  const key = scryptSync(password,user?.salt || 'invalid',64);
  check(user?.active&&!user.activation_hash&&timingSafeEqual(key,user.hash),'Correo o contraseña incorrectos.',401);
  const token = randomBytes(32).toString('hex');
  const maxAge = 8*3600000;
  query('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(),digest(req.cookies.campus || ''));
  query('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),email,Date.now()+maxAge);
  query("INSERT INTO events(created,actor,person,action,detail) VALUES(?,?,?,'Inicio de sesión',?)").run(new Date().toISOString(),email,user.role==='Postulante'?user.name:'',user.role);
  res.cookie('campus',token,{...cookie,maxAge}).json({ok:true});
});
app.use('/api',(req,res,next)=>{
  req.token = digest(req.cookies.campus || '');
  req.user = query('SELECT u.name,u.email,u.initials,u.role,u.areas FROM sessions s JOIN users u ON s.email=u.email WHERE token=? AND expires>? AND u.active=1').get(req.token,Date.now());
  check(req.user,'Inicia sesión de nuevo.',401);
  req.user.areas=JSON.parse(req.user.areas);
  req.admin=req.user.role==='Administrador';
  req.student = req.user.role==='Postulante';
  req.manager = ['Administrador','Coordinadora'].includes(req.user.role);
  next();
});
app.post('/api/logout',(req,res)=>{
  query('DELETE FROM sessions WHERE token=?').run(req.token);
  res.clearCookie('campus',cookie).json({ok:true});
});
app.post('/api/password',(req,res)=>{
  const user=query('SELECT * FROM users WHERE email=?').get(req.user.email);
  const current=field(req.body.current,128), password=field(req.body.password,128);
  check(timingSafeEqual(scryptSync(current,user.salt,64),user.hash),'Contraseña actual incorrecta.',400);
  check(password.length>=12 && current!==password,'Usa una nueva contraseña de al menos 12 caracteres.',400);
  const salt=randomBytes(16).toString('hex');
  transaction(()=>{
    query('UPDATE users SET salt=?,hash=? WHERE email=?').run(salt,scryptSync(password,salt,64),user.email);
    query('DELETE FROM sessions WHERE email=? AND token<>?').run(user.email,req.token);
  });
  res.json({ok:true});
});
const upload=multer({limits:{fileSize:10485760,files:1,fields:14,fieldSize:12000},defParamCharset:'utf8'}).single('file');
let tracker;
app.use('/api',(req,res,next)=>tracker.actor(req,res,next));
const accounts=installAccounts({app,db,query,account,transaction,check,field,publicRouter});
const catalog=installCatalog({app,query,db,transaction,check,field,accounts});
app.use('/api', (req,res,next)=>{ req.catalog=catalog.context(req); next(); });
const records = sql => query(sql).all().map(row=>JSON.parse(row.data));
const offsetDate=offset=>new Date(Date.parse(day()+'T12:00:00-05:00')+offset*86400000).toISOString().slice(0,10);
const scope = req => records('SELECT data FROM applicants').filter(p=>req.admin || (req.manager ? req.user.areas.includes(p.program) : req.student ? p.name===req.user.name : p.tutor===req.user.name || req.catalog.courses.some(c=>c.members.includes(p.name))));
function visible(req) {
  const names = new Set(scope(req).map(p=>p.name));
  return records('SELECT data FROM activities').filter(a=>{
    if(req.admin) return true;
    if(req.student) return a.recipient===req.user.name;
    const subject=req.catalog.courses.find(c=>c.id===a.subjectId);
    return subject?.members.includes(a.recipient) && names.has(a.recipient);
  }).map(a=>{
    const subject=req.catalog.courses.find(c=>c.id===a.subjectId);
    const inaccessible=!subject||(!req.student&&!subject.members.includes(a.recipient));
    let inactive=!subject?.active||!subject.degreeActive;
    if(a.callId){
      const call=query('SELECT start,end FROM calls WHERE id=?').get(a.callId);
      if(!call||day()<call.start||day()>call.end)inactive=true;
    }
    a.closed=inaccessible||(inactive&&!a.submittedAt);
    a.program=subject?.program;
    if(!req.student) delete a.draft;
    if(req.student && a.decision==='Rechazada')a.status='Rechazada';
    return a;
  });
}
function campusState(req){
  const activeNames=new Set(accounts.list().filter(u=>u.active).map(u=>u.name));
  const applicants=scope(req).map(p=>({...p,active:activeNames.has(p.name)}));
  const tasks=req.student ? [] : records('SELECT data FROM tasks').filter(t=>req.admin || (req.manager ? req.user.areas.includes(t.program) : t.assignee===req.user.name));
  for(const task of tasks){
    if(!task.dueDate&&Number.isInteger(task.daysLeft)){
      task.dueDate=offsetDate(task.daysLeft);
      query('UPDATE tasks SET data=? WHERE id=?').run(JSON.stringify(task),task.id);
    }
    const deadline=task.dueDate;
    if(deadline && validDay(deadline)){
      task.daysLeft=Math.round((Date.parse(deadline)-Date.parse(day()))/86400000);
      task.due=new Date(deadline+'T12:00:00-05:00').toLocaleDateString('es-EC',{day:'numeric',month:'short'});
    }
    if(!['Pendiente','En progreso','En espera','Completada','Cancelada'].includes(task.status))task.status='Pendiente';
  }
  const users=req.admin ? accounts.list() : [];
  const faculty=req.user.role==='Coordinadora'?accounts.facultyScope(req).faculty:[];
  const deliverables=visible(req);
  for(const person of applicants) {
    const list=deliverables.filter(a=>a.recipient===person.name);
    const pending=list.filter(a=>!a.submittedAt).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
    person.progress=list.length ? Math.round(100*(1-pending.length/list.length)) : 0;
    person.due=pending[0]?.dueDate || (list.length ? 'Completado' : 'Por definir');
    person.status=!list.length ? 'En curso' : pending.length ? (Date.parse(pending[0].dueDate+'T23:59:59-05:00')<Date.now() ? 'Requiere atención':'En curso') : list.some(a=>a.grade==null) ? 'En revisión' : 'Calificado';
  }
  const staff=accounts.list().filter(u=>u.active&&['Tutor','Coordinadora'].includes(u.role));
  const team=req.admin?staff:staff.filter(u=>u.role==='Tutor'
    ?u.areas.some(area=>req.user.areas.some(program=>area.endsWith(' · '+program)))
    :u.areas.some(program=>req.user.areas.includes(program)));
  const backups=req.admin?backupFiles().map(({name,size,mtimeMs})=>({name,size,created:new Date(mtimeMs).toISOString()})):[];
  return tracker.enrich(req,{...req.catalog,user:req.user,applicants,tasks,deliverables,users,faculty,team:req.student?[]:team.map(({name,role})=>({name,role})),backups});
}
const outlook=process.argv.includes("--outlook")?await (await import("./outlook.mjs")).connectOutlook():null;
tracker=installTracking({outlook,db,app,query,check,field,transaction,publicRouter,accounts,scope,campusState,upload,storeFile});
db.exec(`CREATE TABLE IF NOT EXISTS course_posts(
  id INTEGER PRIMARY KEY, subject INTEGER NOT NULL REFERENCES subjects(id),
  kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, author TEXT NOT NULL, created TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS posts_subject ON course_posts(subject,id)`);
app.post('/api/teaching',(req,res)=>{
  const {subject,kind,title,body}=req.body || {};
  check(req.user.role==='Tutor' && req.catalog.courses.some(c=>c.id===subject && c.active && c.degreeActive));
  check(['module','notice'].includes(kind),'Tipo de publicación inválido.',400);
  query('INSERT INTO course_posts(subject,kind,title,body,author,created) VALUES(?,?,?,?,?,?)')
    .run(subject,kind,field(title,120),field(body,4000),req.user.name,new Date().toISOString());
  res.json({ok:true});
});
app.get('/api/state',(req,res)=>{
  const posts=query('SELECT * FROM course_posts WHERE subject=? ORDER BY id');
  for(const course of req.catalog.courses) course.posts=posts.all(course.id);
  res.json(campusState(req));
});
app.post('/api/backup',async(req,res)=>{
  check(req.admin);
  const filename=await createBackup();
  query("INSERT INTO events(created,actor,action,detail) VALUES(?,?,'Copia de seguridad creada',?)")
    .run(new Date().toISOString(),req.user.email,filename);
  res.json({ok:true,filename});
});
app.post('/api/henry',rateLimit({windowMs:60000,limit:45,keyGenerator:req=>req.user.email,message:{error:'Espera un minuto antes de volver a preguntar.'}}),async(req,res)=>{
  const question=field(req.body?.question,1000);
  const controller=new AbortController();
  res.on('close',()=>controller.abort());
  let reply;
  if(req.body.mode==='draft'){
    check(!req.student);
    check(question.length<=600,'Máximo 600 caracteres.',400);
    try {
      reply=await suggestDraft(question,controller.signal);
    } catch {
      if(res.destroyed)return;
      return res.status(503).json({error:'Ollama no generó una sugerencia válida. Revisa el servicio local o edita el texto manualmente.'});
    }
  }else{
    reply=await answerHenry(question,Array.isArray(req.body.history)?req.body.history:[],campusState(req),controller.signal);
  }
  if(res.destroyed)return;
  check(query('SELECT 1 FROM sessions WHERE token=? AND expires>?').get(req.token,Date.now()),'Inicia sesión de nuevo.',401);
  res.json(reply);
});
app.post('/api/tasks',(req,res)=>{
  const {action='assign',id}=req.body||{};
  const canWorkOnProgram=(candidate,program)=>candidate.role==='Tutor'
    ?candidate.areas.some(area=>area.endsWith(' · '+program))
    :candidate.role==='Coordinadora'&&candidate.areas.includes(program);
  if(action==='create'){
    check(req.manager);
    const applicant=scope(req).find(p=>p.name===req.body.applicant);
    check(applicant,'No tienes acceso al estudiante seleccionado.',403);
    const title=field(req.body.title,100),dueDate=field(req.body.dueDate,10);
    check(validDay(dueDate)&&dueDate>=day(),'La fecha de la acción debe ser válida y no anterior a hoy.',400);
    const type=['Seguimiento','Revisión de evidencia','Administrativa'].includes(req.body.type)?req.body.type:'Seguimiento';
    const priority=['Urgente','Planificada'].includes(req.body.priority)?req.body.priority:'Planificada';
    const assignee=String(req.body.assignee||'');
    const candidate=accounts.list().find(u=>u.active&&u.name===assignee);
    check(!assignee&&(req.admin||req.user.areas.includes(applicant.program))
      ||!!candidate&&(req.admin||canWorkOnProgram(candidate,applicant.program)),
      'El responsable debe estar activo y asignado a la maestría.',400);
    const task={id:randomUUID(),title,applicant:applicant.name,program:applicant.program,type,priority,assignee,dueDate,status:'Pendiente'};
    transaction(()=>{
      query('INSERT INTO tasks VALUES(?,?)').run(task.id,JSON.stringify(task));
      tracker.log(applicant.name,'Acción creada',title+' · '+dueDate+(assignee?' · '+assignee:''));
    });
    return res.json({ok:true,id:task.id});
  }
  const task=records('SELECT data FROM tasks').find(t=>t.id===id);
  check(task,'No se encontró la acción.',404);
  const person=scope(req).find(p=>p.name===task.applicant);
  check(person,'No tienes acceso a esta acción.',403);
  const canManageTask=req.manager&&(req.admin||req.user.areas.includes(task.program));
  if(action==='assign'){
    check(canManageTask);
    const assignee=String(req.body.assignee||'');
    const candidate=accounts.list().find(u=>u.active&&u.name===assignee);
    check(!assignee&&(req.admin||req.user.areas.includes(task.program))
      ||!!candidate&&(req.admin||canWorkOnProgram(candidate,task.program)),
      'El responsable debe estar activo y asignado a la maestría.',400);
    transaction(()=>{
      query('UPDATE tasks SET data=? WHERE id=?').run(JSON.stringify({...task,assignee}),id);
      tracker.log(task.applicant,'Responsable actualizado',task.title+' · '+(assignee||'Sin responsable'));
    });
  } else if(action==='status'){
    const status=req.body.status;
    const canUpdate=canManageTask||(!req.student&&task.assignee===req.user.name);
    check(canUpdate&&['Pendiente','En progreso','En espera','Completada','Cancelada'].includes(status),'No puedes actualizar esta acción.',403);
    if(['Completada','Cancelada'].includes(task.status)&&!canManageTask)check(false,'Solo coordinación puede reabrir o cancelar una acción.',403);
    transaction(()=>{
      query('UPDATE tasks SET data=? WHERE id=?').run(JSON.stringify({...task,status,completedAt:status==='Completada'?new Date().toISOString():null,completedBy:status==='Completada'?req.user.name:null}),id);
      tracker.log(task.applicant,status==='Completada'?'Acción completada':'Estado de acción actualizado',task.title+' · '+task.status+' → '+status);
    });
  } else check(false,'Acción de seguimiento inválida.',400);
  res.json({ok:true});
});
function storeFile(file){
  if(!file) return null;
  check(file.size && file.originalname.length<=200 && /\.(pdf|docx?|pptx?|xlsx?|zip)$/i.test(file.originalname),'Archivo vacío o formato inválido.',400);
  const id=randomUUID();
  query('INSERT INTO files VALUES(?,?,?)').run(id,file.originalname,file.buffer);
  return {id,name:file.originalname};
}
app.get('/api/files/:id',(req,res)=>{
  const id=req.params.id;
  check(scope(req).some(p=>tracker.contacts(p.email).some(c=>c.file?.id===id))||visible(req).some(a=>[a.material?.file,a.file,a.draft?.file,...(a.versions||[]).map(v=>v.file)].some(f=>f?.id===id)));
  const file=query('SELECT * FROM files WHERE id=?').get(id);
  check(file,'Archivo no disponible.',404);
  res.attachment(file.name).type('application/octet-stream').send(Buffer.from(file.body));
});
app.post('/api/activities',upload,(req,res)=>{
  check(!req.student);
  const title=field(req.body.title,100),courseKey=field(req.body.course,220),instructions=field(req.body.instructions,1000);
  const dueDate=field(req.body.dueDate,10), recipient=field(req.body.recipient,80);
  const date=new Date(dueDate+'T23:59:59.999-05:00');
  const subject=req.catalog.courses.find(c=>c.label===courseKey);
  check(subject,'No tienes acceso a esta materia.',403);
  check(subject.active && subject.degreeActive && validDay(dueDate) && date>=new Date(),'Verifica que la materia esté activa y el plazo sea válido.',400);
  const course=subject.name;
  const callId=Number(req.body.callId||0);
  const weight=Number(req.body.weight||1);
  check(Number.isFinite(weight)&&weight>0&&weight<=100,'Peso inválido.',400);
  let rubric=[];
  if(req.body.rubric){
    try{rubric=JSON.parse(req.body.rubric)}catch{check(false,'La rúbrica no tiene un formato válido.',400)}
    check(Array.isArray(rubric)&&rubric.length<=8&&rubric.every(row=>row&&typeof row.name==='string'
      &&row.name.trim().length>0&&row.name.trim().length<=100&&Number.isInteger(row.weight)&&row.weight>=1&&row.weight<=100)
      &&new Set(rubric.map(row=>row.name.trim().toLocaleLowerCase())).size===rubric.length
      &&(!rubric.length||rubric.reduce((sum,row)=>sum+row.weight,0)===100),
      'La rúbrica requiere criterios únicos y pesos que sumen 100%.',400);
  }
  if(callId)check(query('SELECT 1 FROM calls JOIN curriculum ON calls.id=curriculum.call WHERE calls.id=? AND subject=? AND start<=? AND end>=?').get(callId,subject.id,dueDate,dueDate),'Revisa la convocatoria y el plazo.',400);
  const targets=scope(req).filter(p=>(p.callId||0)===callId&&subject.recipients.includes(p.name) && (recipient==='__all__'||recipient===p.name));
  check(targets.length,'No hay estudiantes activos para esta materia.',400);
  transaction(()=>{
    const material={file:storeFile(req.file)};
    for(const person of targets){
      const item={assignedDay:day(),id:randomUUID(),weight,callId,kind:req.body.kind==='Proyecto'?'Proyecto':'Actividad',title,course,subjectId:subject.id,instructions,dueDate,recipient:person.name,instructor:req.user.name,material,rubric,status:'Pendiente'};
      query('INSERT INTO activities VALUES(?,?,?)').run(item.id,item.recipient,JSON.stringify(item));
    }
  });
  res.json({ok:true});
});
function edit(req,change){
  transaction(()=>{
    const item=visible(req).find(x=>x.id===req.params.id);
    check(item);
    change(item);
    tracker.evidence(item,req.body.draft==='true'?'Borrador':item.status==='Calificada'?item.decision:item.status==='Entregada'?'Entrega':'Borrador');
    query('UPDATE activities SET data=? WHERE id=?').run(JSON.stringify(item),item.id);
  });
}
app.post('/api/activities/:id/submit',upload,(req,res)=>{
  check(req.student);
  edit(req,item=>{
    check(!item.closed,'Esta materia ya no está activa.',409);
    check(!item.submittedAt||item.decision==='Rechazada','La entrega ya fue confirmada.',409);
    check(Date.now()<=Date.parse(item.dueDate+'T23:59:59.999-05:00'),'El plazo de entrega terminó.',409);
    const answer=String(req.body.answer || '').trim();
    const previous=item.draft?.file;
    const file=storeFile(req.file) || (previous && previous.id===req.body.keep ? previous : null);
    check(answer.length<=2000 && (answer || file),'Adjunta un archivo o escribe una respuesta.',400);
    if(previous && previous.id!==file?.id) query('DELETE FROM files WHERE id=?').run(previous.id);
    if(req.body.draft==='true') item.draft={answer,file};
    else {
      delete item.draft;
      if(item.decision==='Rechazada'){
        item.versions=[...(item.versions||[]),{
          file:item.file,fileName:item.fileName,submissionText:item.submissionText,
          submittedAt:item.submittedAt,submittedAtISO:item.submittedAtISO,
          reviewedAt:item.reviewedAt,feedback:item.feedback,gradedBy:item.gradedBy,
          grade:item.grade,decision:item.decision,rubricScores:item.rubricScores||[]
        }];
        for(const key of ['grade','feedback','gradedBy','decision','reviewedAt'])delete item[key];
        delete item.rubricScores;
      }
      Object.assign(item,{submittedAtISO:new Date().toISOString(),submissionText:answer,file,fileName:file?.name || '',submittedAt:new Date().toLocaleString('es-EC',{timeZone:'America/Guayaquil'}),status:'Entregada'});
    }
  });
  res.json({ok:true});
});
app.post('/api/activities/:id/grade',(req,res)=>{
  check(!req.student);
  edit(req,item=>{
    check(item.status==='Entregada','La actividad no está pendiente de calificación.',409);
    check(['Aprobada','Rechazada',undefined].includes(req.body.decision),'Decisión inválida.',400);
    let grade=Number(req.body.grade),rubricScores=[];
    if(item.rubric?.length){
      check(Array.isArray(req.body.rubricScores)&&req.body.rubricScores.length===item.rubric.length,'Completa todos los criterios de la rúbrica.',400);
      rubricScores=item.rubric.map((criterion,index)=>{
        const score=req.body.rubricScores[index];
        check(score&&score.name===criterion.name&&score.weight===criterion.weight&&Number.isInteger(score.score)&&score.score>=0&&score.score<=100,'Revisa las notas de la rúbrica.',400);
        return {...criterion,score:score.score};
      });
      grade=Math.round(rubricScores.reduce((total,row)=>total+row.score*row.weight,0))/100;
    }
    check(Number.isFinite(grade)&&grade>=0&&grade<=100&&(item.rubric?.length||Number.isInteger(grade)),'Nota inválida.',400);
    grade=Math.round(grade*10)/10;
    const review={decision:req.body.decision==='Rechazada'?'Rechazada':'Aprobada',reviewedAt:new Date().toISOString(),grade,feedback:field(req.body.feedback,1000),gradedBy:req.user.name,rubricScores};
    Object.assign(item,{...review,reviews:[...(item.reviews||[]),review],status:'Calificada'});
  });
  res.json({ok:true});
});
app.use('/api',(req,res)=>res.status(404).json({error:'Ruta no disponible.'}));
app.use(express.static('dist'));
app.use((err,req,res,next)=>{
  if(err instanceof multer.MulterError) return res.status(400).json({error:'Revisa el adjunto. Máximo 10 MB.'});
  if(!err.publicStatus) console.error(err.message);
  res.status(err.publicStatus || 500).json({error:err.publicStatus ? err.message : 'No se pudo completar la operación.'});
});
const host=process.env.HOST || '127.0.0.1';
const port=Number(process.env.PORT || 3443);
const certPath=join(root,'tls.json');
if(!existsSync(certPath)){
  const ips=Object.values(networkInterfaces()).flat().filter(x=>x.family==='IPv4').map(x=>({type:7,ip:x.address}));
  const pair=await selfsigned.generate([{name:'commonName',value:'Posgrados UIDE local'}],{keySize:2048,algorithm:'sha256',extensions:[{name:'subjectAltName',altNames:[{type:2,value:'localhost'},...ips]}]});
  writeFileSync(certPath,JSON.stringify({key:pair.private,cert:pair.cert}),{mode:0o600});
}
const tls=JSON.parse(readFileSync(certPath,'utf8'));
if(process.argv.includes('--init')) {
  console.log(root,new X509Certificate(tls.cert).fingerprint256);
  db.close();
  process.exit(0);
}
createServer(tls,app).listen(port,host,()=>{
  console.log('HTTPS',host,port,new X509Certificate(tls.cert).fingerprint256);
  const schedule=setTimeout(()=>{
    automaticBackup();
    const timer=setInterval(automaticBackup,86400000);
    timer.unref();
  },600000);
  schedule.unref();
});
