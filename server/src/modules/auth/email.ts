export type EmailProviderState={configured:boolean;provider:string;message:string};
export type EmailDelivery=EmailProviderState&{status:'sent'|'not_configured'|'failed';messageId?:string;errorCode?:string};
type EmailMessage={to:string;subject:string;text:string;html?:string};
type FetchLike=(input:string|URL,init?:RequestInit)=>Promise<Response>;

export function emailProviderState(env:NodeJS.ProcessEnv=process.env):EmailProviderState {
  const provider=(env.EMAIL_PROVIDER??'').trim().toLowerCase();
  const key=(env.EMAIL_API_KEY??(provider==='resend'?env.RESEND_API_KEY:'')??'').trim();
  const from=(env.EMAIL_FROM??'').trim();
  if(provider==='mailpit'&&from)return {configured:true,provider,message:'Mailpit local SMTP/API testing is configured; messages remain on the local test host.'};
  if(provider==='resend'&&key&&from)return {configured:true,provider,message:'Resend transactional email is configured server-side; delivery remains deployment-owned.'};
  if(provider&&provider!=='unconfigured')return {configured:false,provider:'unconfigured',message:`Email provider “${provider}” is declared but credentials or EMAIL_FROM are missing. Delivery remains disabled.`};
  return {configured:false,provider:'unconfigured',message:'Transactional email is not configured in this environment. No verification or recovery token is logged or returned.'};
}

export function emailTemplate(kind:'verification'|'recovery'|'password_changed'|'security_alert',title:string,body:string){return {subject:`ProofPath · ${title}`,text:body,html:`<!doctype html><html><body style="font-family:Arial,sans-serif;color:#202922"><h1>${title}</h1><p>${body.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}</p><p style="color:#66736a;font-size:12px">ProofPath account security notification. If you did not request this, sign in and change your password.</p></body></html>`,kind};}

export async function sendTransactionalEmail(message:EmailMessage,env:NodeJS.ProcessEnv=process.env,fetchImpl:FetchLike=fetch):Promise<EmailDelivery>{
  const state=emailProviderState(env);if(!state.configured)return {...state,status:'not_configured'};
  const base=(env.EMAIL_BASE_URL??(state.provider==='mailpit'?'http://127.0.0.1:8025':'https://api.resend.com')).replace(/\/$/,'');const timeoutMs=Math.max(1000,Math.min(30000,Number(env.EMAIL_TIMEOUT_MS)||8000));const apiKey=(env.EMAIL_API_KEY??(state.provider==='resend'?env.RESEND_API_KEY:'')??'').trim();const from=(env.EMAIL_FROM??'').trim();const senderMatch=from.match(/^(.*?)\s*<([^>]+)>$/);const mailpitBody={From:senderMatch?{Name:senderMatch[1].trim(),Email:senderMatch[2].trim()}:{Email:from},To:[{Email:message.to}],Subject:message.subject,Text:message.text,HTML:message.html??''};let lastCode='EMAIL_PROVIDER_ERROR';
  for(let attempt=0;attempt<2;attempt+=1){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);try{const response=await fetchImpl(`${base}${state.provider==='mailpit'?'/api/v1/send':'/emails'}`,{method:'POST',headers:{...(state.provider==='resend'?{authorization:`Bearer ${apiKey}`}:{}) ,'content-type':'application/json'},body:JSON.stringify(state.provider==='mailpit'?mailpitBody:{from,to:[message.to],subject:message.subject,text:message.text,html:message.html}),signal:controller.signal});if(response.ok){const data=await response.json().catch(()=>({})) as {id?:string;ID?:string};return {...state,status:'sent',messageId:data.id??data.ID};}lastCode=response.status===429?'EMAIL_RATE_LIMITED':response.status>=500?'EMAIL_PROVIDER_UNAVAILABLE':'EMAIL_PROVIDER_REJECTED';if(response.status<500&&response.status!==429)break;await new Promise(resolve=>setTimeout(resolve,250*(attempt+1)));}catch(error){lastCode=error instanceof Error&&error.name==='AbortError'?'EMAIL_PROVIDER_TIMEOUT':'EMAIL_PROVIDER_NETWORK_ERROR';}finally{clearTimeout(timer);}}
  return {...state,status:'failed',errorCode:lastCode,message:'Transactional email delivery failed; no token or message content was logged.'};
}
