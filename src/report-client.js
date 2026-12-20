// Se incluye en el informe descargado para que funcione sin conexión.
const element=id=>document.getElementById(id);
const records=Array.from(document.querySelectorAll('tbody tr'));
const filters=[['program',1],['risk',3]];
for(const [id,index] of filters){
  const values=new Set(records.map(row=>row.cells[index].textContent));
  for(const value of values) element(id).add(new Option(value,value));
}
function update(){
  const query=element('query').value.trim().toLowerCase();
  let total=0,progress=0,high=0,contacts=0;
  for(const row of records){
    const cells=row.cells;
    row.hidden=filters.some(([id,i])=>element(id).value&&element(id).value!==cells[i].textContent)
      || ![0,2].some(i=>cells[i].textContent.toLowerCase().includes(query));
    if(row.hidden)continue;
    total++;
    progress+=Number(row.dataset.progress);
    high+=Number(cells[3].textContent==='Alto');
    contacts+=Number(cells[6].textContent);
  }
  element('total').textContent=total;
  element('average').textContent=total?Math.round(progress/total)+'%':'—';
  element('high').textContent=high;
  element('contacts').textContent=contacts;
  element('scope').textContent=[total?total+' de '+records.length+' estudiantes':'Sin coincidencias',element('program').value,element('risk').value,query].filter(Boolean).join(' · ');
}
document.querySelector('nav').addEventListener('input',update);
element('clear').onclick=()=>{
  for(const field of document.querySelectorAll('input,select'))field.value='';
  update();
};
element('print').onclick=()=>window.print();
update();
