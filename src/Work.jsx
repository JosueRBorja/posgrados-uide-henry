import { useEffect, useRef, useState } from 'react';
export function Attachment({ item }) {
  if (item.file?.id) return <a className="file-link" href={'/api/files/'+item.file.id} download>Descargar {item.file.name}</a>;
  if (!item.file) return item.fileName ? <small>{item.fileName} · ejemplo sin archivo</small> : null;
  return <button type="button" className="file-link" onClick={() => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(item.file);
    link.download = item.file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }}>Descargar {item.file.name}</button>;
}

export function SubmitWork({ assignment, onCancel, onSubmit }) {
  const [answer, write] = useState(assignment.draft?.answer || '');
  const [file, attach] = useState(assignment.draft?.file || null);
  const [error, warn] = useState('');
  const [review, preview] = useState(false);
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  const valid = !!(answer.trim() || file) && !error;
  return <dialog ref={dialog} className="modal assignment-modal work-dialog" aria-labelledby="work-title" onCancel={onCancel}>
    <div className="modal-heading"><div><span className="modal-eyebrow">{review ? '2 DE 2 · REVISAR Y ENVIAR' : '1 DE 2 · PREPARAR ENTREGA'}</span>
      <h2 id="work-title">{assignment.title}</h2><p>{assignment.course} · {assignment.due}</p></div>
      <button className="modal-close" onClick={onCancel} aria-label="Cerrar sin guardar">×</button></div>
    <div className="submission-instructions">{assignment.decision==='Rechazada'&&<p>Correcciones solicitadas: {assignment.feedback}</p>}<strong>Qué debes entregar</strong><p>{assignment.instructions}</p><Attachment item={assignment.material || {}} /></div>
    {review ? <><h3>Tu respuesta</h3><p className="answer">{answer || 'Solo archivo adjunto'}</p><Attachment item={{file}} />
      <p>Al confirmar, tu tutor podrá revisar esta versión. Ya no podrás editarla.</p></> :
      <><p>Escribe una respuesta, adjunta un archivo o haz ambas cosas.</p>
      <label className="form-field">Respuesta<textarea rows="4" maxLength="2000" value={answer} onChange={e => write(e.target.value)} /></label>
      <FileField onChange={attach} onError={warn} file={file} />
      {error && <p role="alert">{error}</p>}</>}
    <p className="demo-data-note">El borrador es privado. Puedes retomarlo desde otro dispositivo.</p>
    <div className="modal-actions">{review ? <>
      <button className="button button-outline" onClick={() => preview(false)}>Editar</button>
      <button className="button button-primary" onClick={() => onSubmit(assignment.id, answer.trim(), file)}>Confirmar entrega</button></> : <>
      <button className="button button-outline" disabled={!valid} onClick={() => onSubmit(assignment.id, answer, file, true)}>Guardar borrador</button>
      <button className="button button-primary" disabled={!valid} onClick={() => preview(true)}>Revisar entrega</button></>}</div>
  </dialog>;
}

export function FileField({file, onChange, onError}) {
  const input = useRef(null);
  return <div className="upload-field">
    <label className="form-field">Adjuntar archivo (opcional)
      <input ref={input} type="file" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.zip" onChange={e => {
        const next = e.target.files[0];
        const invalid = next && (!next.size || next.size > 10485760 || !/\.(pdf|docx?|pptx?|xlsx?|zip)$/i.test(next.name));
        onError(invalid ? 'Elige un archivo no vacío de los formatos indicados, de hasta 10 MB.' : '');
        onChange(invalid ? null : next);
        e.target.value = '';
      }} /><small>PDF, Word, PowerPoint, Excel o ZIP · hasta 10 MB</small>
    </label>
    {file && <button type="button" className="file-link" onClick={() => {onChange(null); onError('');}}>Quitar {file.name} ×</button>}
  </div>;
}
