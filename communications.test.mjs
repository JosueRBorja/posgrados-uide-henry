import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {scanDeadlines,deliver,reminder} from './communications.mjs';
import {whatsappNumber} from './src/contact.mjs';

const activity = {id:'abc',subjectId:1,title:'Proyecto',assignedDay:'2026-12-01',dueDate:'2026-12-20',recipient:'Ana'};
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const q = sql=>db.prepare(sql);
  db.exec(`
    CREATE TABLE reminder_scan(id PRIMARY KEY,scanned);
    CREATE TABLE activities(id,data);
    CREATE TABLE subjects(id,degree,mode,active);
    CREATE TABLE degrees(id,name,active);
    CREATE TABLE users(email,name,role,active,activation_hash,activation_expires);
    CREATE TABLE applicants(name,data);
    CREATE TABLE events(created,actor,person,action,detail);
    CREATE TABLE outbox(id INTEGER PRIMARY KEY,code UNIQUE,email,body,attempt,error,sent);
    INSERT INTO subjects VALUES(1,1,'auto',1);
    INSERT INTO degrees VALUES(1,'Arte',1);
    INSERT INTO users VALUES('ana@example.test','Ana','Postulante',1,NULL,NULL);
    INSERT INTO applicants VALUES('Ana','{"email":"ana@example.test","program":"Arte"}');
  `);
  q('INSERT INTO activities VALUES(?,?)').run(activity.id,JSON.stringify(activity));
  const scan = date=>scanDeadlines(q,date,(...args)=>q('INSERT OR IGNORE INTO outbox(code,email,body) VALUES(?,?,?)').run(...args));
  return {q,scan,rows:()=>q('SELECT * FROM outbox ORDER BY id').all()};
}

test('Cinco hitos por actividad aunque se repita cada consulta',t=>{
  const {scan,rows}=fixture(t);
  for(let i=1;i<=21;i++){
    const date='2026-12-'+String(i).padStart(2,'0');
    scan(date);
    scan(date);
  }
  assert.deepEqual(rows().map(r=>Number(r.code.split(':').pop())),[15,10,5,3,1]);
});

test('Reanudación consolida hitos perdidos, actualiza el texto y descarta alertas anteriores',async t=>{
  const {q,scan,rows}=fixture(t);
  scan('2026-12-05');
  scan('2026-12-16');
  scan('2026-12-16');
  assert.equal(rows().length,2);
  const messages=[];
  const transport={sendMail:m=>messages.push(m)};
  for(const row of rows()) await deliver(q,transport,row,'2026-12-16');
  assert.equal(messages.length,1);
  assert.match(messages[0].text,/Faltan 4 días/);
  assert.match(rows()[1].code,/:5$/);
  assert.equal(reminder({...activity,assignedDay:'2026-12-16'},'2026-12-16','2026-12-01'),undefined);
  assert.equal(reminder(activity,'2026-12-20','2026-12-01'),undefined);
});

test('Dos consumidores y un corte tras la aceptación no repiten el envío',async t=>{
  const {q,scan,rows}=fixture(t);
  const today='2026-12-19';
  scan(today);
  let calls=0;
  const transport={async sendMail(){calls++;throw Error('desconexión')}};
  const send=()=>deliver(q,transport,rows()[0],today);
  await Promise.all([send(),send()]);
  q("UPDATE outbox SET attempt='2000-01-01'").run();
  await send();
  assert.equal(calls,1);
  assert.equal(rows()[0].error,'Por verificar');
});

test('Rechazo transitorio espera diez minutos y respeta la matrícula al reintentar',async t=>{
  const {q,scan,rows}=fixture(t);
  const today='2026-12-19';
  scan(today);
  let calls=0;
  const transport={sendMail(){calls++;throw {responseCode:451}}};
  const send=()=>deliver(q,transport,rows()[0],today);
  await send();
  await send();
  assert.equal(calls,1);
  q("UPDATE outbox SET attempt='2000-01-01'").run();
  await send();
  assert.equal(calls,2);
  q("UPDATE applicants SET data=json_set(data,'$.excludedSubjects',json('[1]'))").run();
  await send();
  assert.match(rows()[0].error,/Omitido/);
  assert.equal(calls,2);
});

test('La entrega previa al despacho anula el recordatorio pendiente',async t=>{
  const {q,scan,rows}=fixture(t);
  scan('2026-12-19');
  q('UPDATE activities SET data=?').run(JSON.stringify({...activity,submittedAt:'2026-12-19'}));
  let count=0;
  await deliver(q,{sendMail(){count++}},rows()[0],'2026-12-19');
  assert.equal(count,0);
  assert.match(rows()[0].error,/Omitido/);
});

test('WhatsApp exige formato válido y rechaza enlaces incrustados',()=>{
  assert.equal(whatsappNumber('099 123 4567'),'593991234567');
  assert.equal(whatsappNumber('+593 99 123 4567'),'593991234567');
  assert.equal(whatsappNumber('+34 600 123 456'),'34600123456');
  for(const input of [null,'','123456','+5930991234567','0991234567?text=x']) assert.equal(whatsappNumber(input),'');
});
