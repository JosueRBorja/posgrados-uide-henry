const milestones = [1, 3, 5, 10, 15];
const daysApart = (end, start) => (Date.parse(end) - Date.parse(start)) / 86400000;

export function reminder(a, today, previous) {
  const left = daysApart(a.dueDate, today);
  if (!(left > 0) || (a.submittedAt && a.decision !== 'Rechazada')) return;
  const first = a.assignedDay || previous || today;
  // Include the current day on every scan for late assignments and corrections.
  const threshold = milestones.find(n => n >= left && n <= daysApart(a.dueDate, first)
    && (n === left || (previous && n < daysApart(a.dueDate, previous))));
  if (!threshold) return;
  return {code:'plazo:'+a.id+':'+a.dueDate+':'+threshold, left};
}

export function scanDeadlines(query, today, queue) {
  const previous = query('SELECT scanned FROM reminder_scan WHERE id=1').get()?.scanned;
  for (const {data} of query('SELECT data FROM activities').all()) {
    const a = JSON.parse(data);
    const alert = reminder(a,today,previous);
    if (!alert) continue;
    const email = recipient(query,a,today);
    if (email) queue(alert.code,email,deadlineText(a,alert.left));
  }
  query('INSERT OR REPLACE INTO reminder_scan VALUES(1,?)').run(today);
}

function recipient(query,a,today) {
  const row = query(`SELECT p.data,s.mode FROM applicants p JOIN users u ON u.name=p.name
    JOIN subjects s ON s.id=? JOIN degrees d ON d.id=s.degree
    WHERE p.name=? AND u.active AND u.role='Postulante' AND u.email=json_extract(p.data,'$.email')
    AND s.active AND d.active AND d.name=json_extract(p.data,'$.program')`).get(a.subjectId,a.recipient);
  if (!row) return;
  const p = JSON.parse(row.data);
  if ((p.callId||0)!==(a.callId||0)) return;
  if (p.callId && !query(`SELECT 1 FROM calls c JOIN curriculum m ON m.call=c.id
    WHERE c.id=? AND m.subject=? AND ? BETWEEN c.start AND c.end`).get(p.callId,a.subjectId,today)) return;
  if (row.mode==='manual' ? !query('SELECT 1 FROM enrollment WHERE subject=? AND email=?').get(a.subjectId,p.email)
    : p.excludedSubjects?.includes(a.subjectId)) return;
  return p.email;
}

function deadlineText(a,left) {
  return (left===1?'Falta 1 día':'Faltan '+left+' días')+' para '+a.title+' · '+a.dueDate;
}

// Recheck after waiting in the queue, including retries after a provider outage.
export function currentDeadline(query,row,today) {
  const [,id,due,n] = row.code.split(':');
  const record = query('SELECT data FROM activities WHERE id=?').get(id);
  if (!record) return;
  const a = JSON.parse(record.data);
  const left = daysApart(due,today);
  if (a.dueDate!==due || !(left>0) || milestones.find(m=>m>=left)!==Number(n)
      || (a.submittedAt && a.decision!=='Rechazada') || recipient(query,a,today)!==row.email) return;
  return deadlineText(a,left);
}

export async function deliver(query,transport,row,today,from) {
  const invite = row.code.startsWith('invite:');
  const user = query('SELECT name,activation_expires,activation_hash FROM users WHERE email=? AND active=1').get(row.email);
  const body = row.code.startsWith('plazo:') ? currentDeadline(query,row,today) : row.body;
  if (!user || !body || (invite && (!user.activation_hash || user.activation_expires<=Date.now()
      || row.code!=='invite:'+row.email+':'+user.activation_expires))) {
    query("UPDATE outbox SET error='Omitido · sin vigencia' WHERE id=? AND sent IS NULL AND error IS NOT 'Por verificar'").run(row.id);
    return;
  }
  // A crash after this atomic claim is ambiguous. Never replay it blindly.
  const claimed = query(`UPDATE outbox SET attempt=datetime('now'),error='Por verificar',body=?
    WHERE id=? AND sent IS NULL AND (error IS NULL OR error LIKE 'Reintentar%')
    AND (attempt IS NULL OR attempt<=datetime('now','-10 minutes'))`).run(body,row.id);
  if (!claimed.changes) return;
  const subject = invite?'Activación de cuenta':row.code.startsWith('plazo:')?'Recordatorio de entrega':'Actualización académica';
  try {
    await transport.sendMail({from,to:row.email,subject:'Posgrados UIDE · '+subject,
      text:body+'\nConsulta el detalle en el campus.',messageId:'<'+row.id+'.campus@posgrados.local>'});
  } catch (e) {
    const status = e.responseCode || e.status;
    const retry = ['EDNS','ECONNREFUSED','ENOTFOUND','EAI_AGAIN'].includes(e.code)
      || (e.responseCode>=400 && e.responseCode<500) || e.status===429;
    const error = retry?'Reintentar en 10 min':status>=400 && status<600?'Rechazado · revisar':'Por verificar';
    query('UPDATE outbox SET error=? WHERE id=?').run(error,row.id);
    return;
  }
  const sent = new Date().toISOString();
  query('UPDATE outbox SET sent=?,error=NULL,body=? WHERE id=?').run(sent,invite?'Invitación de activación enviada.':body,row.id);
  query("INSERT INTO events(created,actor,person,action,detail) VALUES(?,'Sistema',?,'Correo enviado',?)")
    .run(sent,user.name,invite?subject:body);
}
