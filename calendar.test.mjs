import test from 'node:test';
import assert from 'node:assert/strict';
import {campusDay, validDay, period, shift, stateOf, indexDays} from './calendar.mjs';

test('Medianoche de Ecuador y fechas imposibles',()=>{
  assert.equal(campusDay(new Date('2027-01-01T04:59:59Z')),'2026-12-31');
  assert.equal(campusDay(new Date('2027-01-01T05:00:00Z')),'2027-01-01');
  assert.equal(validDay('2026-02-29'),false);
  assert.equal(validDay('2028-02-29'),true);
});
test('Mes bisiesto y semana que cruza el cambio de año',()=>{
  assert.equal(period('2028-02-01').days.length,29);
  assert.equal(shift('2026-12-31',0,1),'2027-01-01');
  const week=period('2027-01-03',true);
  assert.equal(week.start,'2026-12-28');
  assert.equal(week.end,'2027-01-03');
  assert.equal(week.days.length,7);
});
test('Las entregas del mismo día se conservan y las calificadas no vencen',()=>{
  const task={dueDate:'2026-10-01'};
  const done={...task,status:'Calificada'};
  assert.equal(indexDays([task,done]).get(task.dueDate).length,2);
  assert.equal(stateOf(task,task.dueDate),'Pendiente');
  assert.equal(stateOf(task,'2026-10-02'),'Vencida');
  assert.equal(stateOf(done,'2026-10-02'),'Calificada');
});
