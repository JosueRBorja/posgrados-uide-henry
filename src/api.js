export async function api(path, body, signal) {
  const form = body instanceof FormData;
  const response = await fetch('/api/' + path, body ? {
    method:'POST', signal,
    headers:form ? {'X-Campus':'1'} : {'X-Campus':'1','Content-Type':'application/json'},
    body:form ? body : JSON.stringify(body)
  } : {cache:'no-store'});
  const result = await response.json();
  if(!response.ok) throw Object.assign(new Error(result.error), {status:response.status});
  return result;
}

export function addFile(form, file) {
  if (file instanceof File) form.set('file',file);
  else if(file?.id) form.set('keep',file.id);
  return form;
}
