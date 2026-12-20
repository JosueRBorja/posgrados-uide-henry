import behavior from './report-client.js?raw';
import {campusDay} from '../calendar.mjs';

const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
})[c]);

export function downloadReport(people){
  const date=new Date().toLocaleString('es-EC',{timeZone:'America/Guayaquil'});
  const rows=people.map(p=>{
    const progress=Math.max(0,Math.min(100,Number(p.progress)||0));
    const cells=[p.name,p.program,p.tutor,p.risk,p.status,p.due,p.contacts.length];
    return '<tr data-progress="'+progress+'">'+cells.map(v=>'<td>'+escapeHtml(v)+'</td>').join('')+
      '<td><progress max="100" value="'+progress+'"></progress> '+progress+'%</td></tr>';
  }).join('');
  const html=`<!doctype html><html lang="es"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
  <title>Seguimiento académico · UIDE</title>
  <style>
  body{font:15px/1.5 system-ui;color:#253149;background:#f5f7fb;margin:4% auto;padding:0 4%;max-width:1280px}
  h1{margin:5px 0}header{color:#790036;border-top:5px solid;padding-top:16px}
  section,nav{display:flex;gap:12px;flex-wrap:wrap;margin:22px 0}
  article,main,input,select,button{background:white;border:1px solid #dddfe5;border-radius:10px;padding:12px;font:inherit;color:inherit;max-width:100%;box-sizing:border-box}
  article{flex:1 1 140px}strong{display:block;font-size:26px;color:#790036}
  button{cursor:pointer}main{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}
  th,td{padding:12px 9px;border-bottom:1px solid #e0e5ef}th{background:#f6eff3}
  progress{width:66px;accent-color:#267263}td:last-child{white-space:nowrap}
  @page{size:landscape;margin:12mm}
  @media print{nav{display:none}body{background:white;padding:0;margin:0}main{overflow:visible;padding:0}table{font-size:10px}td,th{padding:6px;overflow-wrap:anywhere}tr{break-inside:avoid}}
  </style>
  <header>UIDE · POSGRADOS<h1>Seguimiento académico</h1></header>
  <p>Datos al ${escapeHtml(date)} · Ecuador continental · Uso interno</p>
  <nav><input id="query" type="search" aria-label="Buscar" placeholder="Estudiante o tutor">
  <select id="program" aria-label="Maestría"><option value="">Todas las maestrías</option></select>
  <select id="risk" aria-label="Riesgo"><option value="">Todos los riesgos</option></select>
  <button id="clear">Restablecer</button><button id="print">Imprimir / PDF</button></nav>
  <section aria-live="polite"><article>Estudiantes<strong id="total"></strong></article><article>Avance promedio<strong id="average"></strong></article>
  <article>Riesgo alto<strong id="high"></strong></article><article>Contactos registrados<strong id="contacts"></strong></article></section>
  <p id="scope"></p><main><table><thead><tr><th>Estudiante</th><th>Maestría</th><th>Tutor</th><th>Riesgo</th><th>Estado</th><th>Plazo</th><th>Contactos</th><th>Avance</th></tr></thead>
  <tbody>${rows}</tbody></table></main><p>El avance indica el porcentaje de actividades entregadas. Prioriza los casos de riesgo alto y revisa sus plazos en el campus.</p>
  <script>${behavior}</script></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');
  link.download='Seguimiento-UIDE-'+campusDay()+'.html';
  link.href=url;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
