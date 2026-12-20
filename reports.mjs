import PDFDocument from 'pdfkit';
import write from 'write-excel-file/node';
export async function report(req,res,state,rows,check){
  const {type,format}=req.params;
  check(['individual','general','seguimientos'].includes(type)&&['pdf','xlsx'].includes(format));
  const title='Posgrados UIDE · '+type;
  const date=new Date().toISOString();
  const data=[['Nombre','Programa','Inscripción','Avance %','Días pendientes','Tutor','Seguimientos','Estado','Riesgo','Nota','Convocatoria'],...rows.map(p=>[p.name,p.program,p.registeredAt,p.progress,p.days,p.tutor,p.contacts.length,p.status,p.risk,p.score,p.call])];
  if(type==='individual'){
    check(rows.length===1);
    const p=rows[0];
    data.push(['Correo','Documento','Ciudad','Teléfono','Dirección'],[p.email,p.document,p.city,p.phone,p.address],['Cursos',...p.courses],['Actividad','Materia','Plazo','Entrega','Archivo','Estado','Revisor','Fecha revisión','Nota','Observaciones','ID']);
    for(const a of state.deliverables.filter(a=>a.recipient===p.name))data.push([a.title,a.course,a.dueDate,a.submittedAt,a.fileName,a.decision||a.status,a.gradedBy,a.reviewedAt,a.grade,a.feedback,a.id]);
  }
  if(type!=='general'){
    data.push(['N.º','Fecha','Responsable','Contacto','Acción','Resultado','Respuesta','Próxima acción','Estado final','Estudiante','Observaciones','Compromisos','Recomendaciones','Evidencia']);
    for(const p of rows)for(const c of p.contacts)data.push([c.id,c.created,c.actor,c.channel,c.action,c.result,c.studentReply||c.response,c.next,c.status,p.name,c.notes,c.commitments,c.recommendations,c.file?.name]);
  }
  const clean=data.map(row=>row.map(v=>v??'—'));
  res.attachment(type+'.'+format);
  if(format==='xlsx'){
    const book=write([[title,date,req.user.name],...clean],{columns:Array.from({length:Math.max(...clean.map(r=>r.length))},()=>({width:29}))});
    return res.send(await book.toBuffer());
  }
  const pdf=new PDFDocument({size:'A4',margin:42});
  pdf.pipe(res);pdf.fontSize(19).fillColor('#650033').text(title);
  pdf.fontSize(10).text(date+' · '+req.user.name).moveDown();
  for(const row of clean){
    if(pdf.y>710)pdf.addPage();
    const header=['Nombre','Correo','Cursos','Actividad','N.º'].includes(row[0]);
    pdf.font(header?'Helvetica-Bold':'Helvetica').fontSize(10).fillColor(header?'#720039':'#302b31').text(row.join('  |  '),{lineGap:3}).moveDown(.55);
  }
  pdf.end();
}
