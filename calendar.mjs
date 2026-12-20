// Las fechas académicas representan días civiles de Ecuador continental.
export function campusDay(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Guayaquil', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
}

export function asDate(day) {
  return new Date(day + 'T12:00:00Z');
}

export function validDay(day) {
  const date = asDate(day);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}

export function shift(day, days = 0, months = 0) {
  const date = asDate(day);
  if (months) date.setUTCMonth(date.getUTCMonth() + months, 1);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function period(anchor, weekly) {
  const first = weekly ? anchor : anchor.slice(0, 8) + '01';
  const offset = (asDate(first).getUTCDay() + 6) % 7;
  const start = weekly ? shift(first, -offset) : first;
  const end = weekly ? shift(start, 6) : shift(first, -1, 1);
  const length = weekly ? 7 : asDate(end).getUTCDate();
  return {
    start, end, offset: weekly ? 0 : offset,
    days: Array.from({length}, (_, i) => shift(start, i))
  };
}

export function stateOf(item, today) {
  if (item.status === 'Calificada' || item.status === 'Entregada') return item.status;
  if (item.closed) return 'Cerrada';
  if (item.dueDate < today) return 'Vencida';
  return item.draft ? 'Borrador' : 'Pendiente';
}

export function indexDays(items) {
  const days = new Map();
  for (const item of items) {
    if (!days.has(item.dueDate)) days.set(item.dueDate, []);
    days.get(item.dueDate).push(item);
  }
  return days;
}
