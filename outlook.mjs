import {PublicClientApplication} from '@azure/msal-node';
export async function connectOutlook(){
  const clientId=process.env.MS_CLIENT_ID;
  if(!clientId)throw Error('Define MS_CLIENT_ID con el identificador público de tu aplicación de Microsoft Entra.');
  const tenant=process.env.MS_TENANT_ID||'common';
  if(!/^[a-z0-9.-]+$/i.test(tenant))throw Error('Tenant inválido');
  const client=new PublicClientApplication({auth:{clientId,authority:'https://login.microsoftonline.com/'+tenant}});
  const scopes=['https://graph.microsoft.com/Mail.Send'];
  const {account}=await client.acquireTokenByDeviceCode({scopes,deviceCodeCallback:info=>console.log(info.message)});
  console.log('Cuenta de envío conectada:',account.username);
  return {async sendMail({to,subject,text}){
    const {accessToken}=await client.acquireTokenSilent({account,scopes});
    const result=await fetch('https://graph.microsoft.com/v1.0/me/sendMail',{
      method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
      body:JSON.stringify({message:{subject,body:{contentType:'Text',content:text},toRecipients:[{emailAddress:{address:to}}]}}),
      signal:AbortSignal.timeout(30000)
    });
    if(result.status!==202)throw Object.assign(Error('Microsoft Graph'),{code:'Graph '+result.status,status:result.status});
  }};
}
