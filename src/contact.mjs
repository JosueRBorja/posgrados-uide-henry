export function whatsappNumber(phone='') {
  const value = String(phone).trim().replace(/[\s()-]/g,'');
  if (/^09\d{8}$/.test(value)) return '593'+value.slice(1);
  if (/^\+?5939\d{8}$/.test(value)) return value.replace('+','');
  if (/^\+(?!593)[1-9]\d{7,14}$/.test(value)) return value.slice(1);
  return '';
}
