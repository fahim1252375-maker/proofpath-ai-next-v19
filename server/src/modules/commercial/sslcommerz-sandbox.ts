export type PaymentAdapterState={configured:boolean;enabled:boolean;provider:'sslcommerz';environment:'sandbox';missing:string[];message:string};
export type CheckoutRequest={amount:string;currency:'BDT';transactionId:string;successUrl:string;failUrl:string;cancelUrl:string;ipnUrl:string;customer:{name:string;email:string;address:string;city:string;postcode:string;country:'Bangladesh';phone:string};productName:string};
export type CheckoutResult={status:'created'|'not_configured'|'failed';gatewayUrl?:string;sessionKey?:string;errorCode?:string};
export type ValidationResult={valid:boolean;status:'VALID'|'VALIDATED'|'INVALID'|'UNAVAILABLE';transactionId?:string;validationId?:string;amount?:string;currency?:string;bankTransactionId?:string;errorCode?:string};
type FetchLike=(input:string|URL,init?:RequestInit)=>Promise<Response>;

const SESSION_URL='https://sandbox.sslcommerz.com/gwprocess/v4/api.php';
const VALIDATION_URL='https://sandbox.sslcommerz.com/validator/api/validationserverAPI.php';
function value(env:NodeJS.ProcessEnv,key:string){return env[key]?.trim()??'';}
function credentials(env:NodeJS.ProcessEnv){return{storeId:value(env,'SSLCOMMERZ_SANDBOX_STORE_ID'),storePassword:value(env,'SSLCOMMERZ_SANDBOX_STORE_PASSWORD')};}
function safeHttps(value:string){try{const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}}
function sandboxGateway(value:string){try{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='sandbox.sslcommerz.com'&&!url.username&&!url.password;}catch{return false;}}

/** The adapter deliberately pins sandbox hosts; there is no live-mode URL or credential fallback. */
export function sslCommerzSandboxState(env:NodeJS.ProcessEnv=process.env):PaymentAdapterState{
 const {storeId,storePassword}=credentials(env),missing:string[]=[];
 if(value(env,'SSLCOMMERZ_SANDBOX_ENABLED')!=='true')missing.push('SSLCOMMERZ_SANDBOX_ENABLED=true');
 if(!storeId)missing.push('SSLCOMMERZ_SANDBOX_STORE_ID');if(!storePassword)missing.push('SSLCOMMERZ_SANDBOX_STORE_PASSWORD');
 if(!safeHttps(value(env,'PUBLIC_API_BASE_URL')))missing.push('PUBLIC_API_BASE_URL (HTTPS)');
 return{configured:missing.length===0,enabled:value(env,'SSLCOMMERZ_SANDBOX_ENABLED')==='true',provider:'sslcommerz',environment:'sandbox',missing,message:missing.length?'SSLCOMMERZ sandbox checkout is unavailable until sandbox configuration and HTTPS callbacks are supplied.':'Sandbox credentials and HTTPS callback base are configured; no provider request has been verified.'};
}

export async function createSslCommerzSandboxSession(input:CheckoutRequest,env:NodeJS.ProcessEnv=process.env,fetchImpl:FetchLike=fetch):Promise<CheckoutResult>{
 const state=sslCommerzSandboxState(env);if(!state.configured)return{status:'not_configured'};
 if(!/^[A-Za-z0-9_-]{8,64}$/.test(input.transactionId)||!/^\d{1,10}\.\d{2}$/.test(input.amount)||!safeHttps(input.successUrl)||!safeHttps(input.failUrl)||!safeHttps(input.cancelUrl)||!safeHttps(input.ipnUrl)||input.currency!=='BDT')return{status:'failed',errorCode:'PAYMENT_INVALID_REQUEST'};
 const {storeId,storePassword}=credentials(env);const body=new URLSearchParams({store_id:storeId,store_passwd:storePassword,total_amount:input.amount,currency:input.currency,tran_id:input.transactionId,success_url:input.successUrl,fail_url:input.failUrl,cancel_url:input.cancelUrl,ipn_url:input.ipnUrl,cus_name:input.customer.name,cus_email:input.customer.email,cus_add1:input.customer.address,cus_city:input.customer.city,cus_postcode:input.customer.postcode,cus_country:input.customer.country,cus_phone:input.customer.phone,product_name:input.productName,product_category:'Education services',product_profile:'non-physical-goods'});
 try{const response=await fetchImpl(SESSION_URL,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body,signal:AbortSignal.timeout(8000)});if(!response.ok)return{status:'failed',errorCode:'PAYMENT_PROVIDER_UNAVAILABLE'};const data=await response.json() as {status?:string;GatewayPageURL?:string;sessionkey?:string};if(data.status!=='SUCCESS'||!data.GatewayPageURL||!data.sessionkey||!sandboxGateway(data.GatewayPageURL))return{status:'failed',errorCode:'PAYMENT_SESSION_REJECTED'};return{status:'created',gatewayUrl:data.GatewayPageURL,sessionKey:data.sessionkey};}catch{return{status:'failed',errorCode:'PAYMENT_PROVIDER_UNAVAILABLE'};}
}

/** SSLCOMMERZ IPN is confirmed through its order-validation API, not trusted from callback fields. */
export async function validateSslCommerzSandboxTransaction(validationId:string,env:NodeJS.ProcessEnv=process.env,fetchImpl:FetchLike=fetch):Promise<ValidationResult>{
 const state=sslCommerzSandboxState(env);if(!state.configured)return{valid:false,status:'UNAVAILABLE',errorCode:'PAYMENT_NOT_CONFIGURED'};
 if(!/^[A-Za-z0-9_-]{1,80}$/.test(validationId))return{valid:false,status:'INVALID',errorCode:'PAYMENT_INVALID_VALIDATION_ID'};
 const {storeId,storePassword}=credentials(env),url=new URL(VALIDATION_URL);url.search=new URLSearchParams({val_id:validationId,store_id:storeId,store_passwd:storePassword,format:'json'}).toString();
 try{const response=await fetchImpl(url,{method:'GET',signal:AbortSignal.timeout(8000)});if(!response.ok)return{valid:false,status:'UNAVAILABLE',errorCode:'PAYMENT_PROVIDER_UNAVAILABLE'};const data=await response.json() as {status?:string;tran_id?:string;val_id?:string;amount?:string;currency?:string;bank_tran_id?:string};const valid=(data.status==='VALID'||data.status==='VALIDATED')&&data.val_id===validationId;return{valid,status:valid?data.status as 'VALID'|'VALIDATED':'INVALID',transactionId:data.tran_id,validationId:data.val_id,amount:data.amount,currency:data.currency,bankTransactionId:data.bank_tran_id,...(!valid?{errorCode:'PAYMENT_VALIDATION_REJECTED'}:{})};}catch{return{valid:false,status:'UNAVAILABLE',errorCode:'PAYMENT_PROVIDER_UNAVAILABLE'};}
}
