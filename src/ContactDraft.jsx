import {useEffect,useRef,useState} from 'react';
import {api} from './api';
import {whatsappNumber} from './contact.mjs';

export default function ContactDraft({person}) {
  const [message,setMessage] = useState('Hola, soy del equipo de Posgrados UIDE. Por favor, revisa tus pendientes en el campus. ¿Necesitas ayuda?');
  const number = whatsappNumber(person.phone);
  const request=useRef(null);
  const [busy,setBusy]=useState(false);
  const [proposal,setProposal]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>()=>request.current?.abort(),[]);
  async function improve(){
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);
    setError('');
    try{
      const result=await api('henry',{mode:'draft',question:message},controller.signal);
      setProposal(result.text);
    }catch(e){
      if(!controller.signal.aborted)setError(e.message);
    }finally{
      setBusy(false);
    }
  }
  const text = encodeURIComponent(message.trim());
  return <details className="contact-draft">
    <summary>Preparar contacto · correo o WhatsApp</summary>
    <p>{person.email} · {person.phone || 'Sin teléfono registrado'}</p>
    <label className="form-field">Mensaje para {person.name}
      <textarea rows={4} maxLength={600} readOnly={busy} value={message} onChange={e=>{setMessage(e.target.value);setProposal('');setError('')}}/>
    </label>
    <small>Henry usa Ollama en el servidor local. Solo se consulta el texto del borrador.</small>
    <div>
      {busy ? <button type="button" className="button button-outline" onClick={()=>request.current.abort()}>Cancelar generación</button>
        : !proposal && <button type="button" className="button button-outline" disabled={!text} onClick={improve}>Mejorar con Henry</button>}
    </div>
    <section aria-live="polite">
      {busy && 'Henry está redactando…'}
      {error && <p role="alert">{error}</p>}
      {proposal && <>
        <strong>Sugerencia de Henry · revisa los datos</strong>
        <p style={{whiteSpace:'pre-wrap'}}>{proposal}</p>
        <button type="button" className="button button-primary" onClick={()=>{setMessage(proposal);setProposal('')}}>Usar sugerencia</button>{' '}
        <button type="button" className="button button-outline" onClick={()=>setProposal('')}>Descartar</button>
      </>}
    </section>
    <p>Verifica el destinatario y su autorización. Evita datos sensibles. Al abrir WhatsApp compartirás el número y el borrador con ese servicio. Tú decides si lo envías.</p>
    {!number && <p>Para WhatsApp se necesita un móvil ecuatoriano o un número internacional con +. El estudiante puede actualizar su perfil.</p>}
    {text ? <div>
      {/^[\w.+-]+@[\w.-]+$/.test(person.email) && <a className="button button-outline" href={'mailto:'+encodeURIComponent(person.email).replace('%40','@')+'?subject=Posgrados%20UIDE&body='+text}>Preparar correo</a>}
      {number && <a className="button button-outline" href={'https://wa.me/'+number+'?text='+text} target="_blank" rel="noopener noreferrer">Abrir WhatsApp · +{number}</a>}
    </div> : <p>Escribe un mensaje para continuar.</p>}
    <small>Después del contacto, registra el resultado en el formulario de seguimiento.</small>
  </details>
}
