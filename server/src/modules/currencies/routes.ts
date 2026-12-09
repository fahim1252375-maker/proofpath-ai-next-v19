import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pool } from '../../../db/index.js';
import { requireAuth } from '../../auth.js';
import { asyncRoute, badRequest } from '../../lib.js';

const router=Router();
const limiter=rateLimit({windowMs:60_000,limit:30,standardHeaders:true,legacyHeaders:false,message:{error:{code:'RATE_LIMITED',message:'Too many currency requests. Try again shortly.'}}});
const provider='Frankfurter blended reference rates';
const refreshAfterMs=6*60*60*1000,staleAfterDays=4;
type RateRow={base_currency:string;quote_currency:string;rate:string;rate_date:string|Date;provider:string;provider_sources:string[];fetched_at:string|Date};
function present(row:RateRow|null,refreshStatus:'current'|'unavailable'){
 if(!row)return{available:false,stale:true,baseCurrency:null,quoteCurrency:'BDT',rate:null,provider,providerSources:[],rateDate:null,lastUpdatedAt:null,refreshStatus};
 const day=row.rate_date instanceof Date?row.rate_date.toISOString().slice(0,10):String(row.rate_date).slice(0,10);
 return{available:true,stale:Date.now()-new Date(`${day}T00:00:00Z`).getTime()>staleAfterDays*86400000,baseCurrency:row.base_currency.trim(),quoteCurrency:row.quote_currency.trim(),rate:Number(row.rate),provider:row.provider,providerSources:Array.isArray(row.provider_sources)?row.provider_sources:[],rateDate:day,lastUpdatedAt:row.fetched_at,refreshStatus};
}
router.get('/rates',requireAuth,limiter,asyncRoute(async(req,res)=>{
 const base=typeof req.query.base==='string'?req.query.base.trim().toUpperCase():'';
 if(!/^[A-Z]{3}$/.test(base))throw badRequest('Provide a three-letter source currency code.');
 if(base==='BDT'){const now=new Date().toISOString();res.json({available:true,stale:false,baseCurrency:'BDT',quoteCurrency:'BDT',rate:1,provider:'Identity conversion',providerSources:[],rateDate:now.slice(0,10),lastUpdatedAt:now,refreshStatus:'current'});return;}
 const cachedResult=await pool.query<RateRow>('SELECT * FROM exchange_rate_cache WHERE base_currency=$1 AND quote_currency=$2',[base,'BDT']);const cached=cachedResult.rows[0]??null;
 if(cached&&Date.now()-new Date(cached.fetched_at).getTime()<refreshAfterMs){res.json(present(cached,'current'));return;}
 try{
  const response=await fetch(`https://api.frankfurter.dev/v2/rate/${base.toLowerCase()}/bdt?expand=providers`,{headers:{accept:'application/json'},signal:AbortSignal.timeout(6500)});
  if(!response.ok)throw new Error(`Rate provider returned ${response.status}`);
  const data=await response.json() as {base?:string;quote?:string;rate?:number;date?:string;providers?:Array<{key?:string;excluded?:boolean}>};
  if(data.base?.toUpperCase()!==base||data.quote?.toUpperCase()!=='BDT'||!Number.isFinite(data.rate)||Number(data.rate)<=0||!data.date||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(data.date))throw new Error('Invalid rate response');
  const sources=(data.providers??[]).filter(x=>x.excluded!==true).map(x=>x.key).filter((x):x is string=>Boolean(x));
  const saved=await pool.query<RateRow>(`INSERT INTO exchange_rate_cache(base_currency,quote_currency,rate,rate_date,provider,provider_sources,fetched_at) VALUES($1,'BDT',$2,$3,$4,$5::jsonb,now()) ON CONFLICT(base_currency,quote_currency) DO UPDATE SET rate=EXCLUDED.rate,rate_date=EXCLUDED.rate_date,provider=EXCLUDED.provider,provider_sources=EXCLUDED.provider_sources,fetched_at=EXCLUDED.fetched_at RETURNING *`,[base,data.rate,data.date,provider,JSON.stringify(sources)]);
  res.json(present(saved.rows[0],'current'));
 }catch{res.json(present(cached,'unavailable'));}
}));
export default router;
