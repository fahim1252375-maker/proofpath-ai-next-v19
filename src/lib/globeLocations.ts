export type VerifiedUniversityLocation={id:string;name:string;countryCode:string;city:string|null;latitude:number;longitude:number;officialSourceUrl:string;verificationStatus:'officially_verified';lastVerifiedAt:string};
type Row=Record<string,unknown>;
const text=(value:unknown)=>typeof value==='string'&&value.trim()?value.trim():null;
const finite=(value:unknown)=>typeof value==='number'?value:typeof value==='string'&&value.trim()?Number(value):Number.NaN;
function httpsUrl(value:unknown){const raw=text(value);if(!raw)return null;try{const url=new URL(raw);return url.protocol==='https:'&&!url.username&&!url.password?url.toString():null}catch{return null}}

/** Accept only explicit, reviewed coordinate provenance. City/country fields are never geocoded or converted to centroids. */
export function parseVerifiedUniversityLocations(payload:unknown):VerifiedUniversityLocation[]{
 const rows=Array.isArray(payload)?payload:(payload&&typeof payload==='object'&&Array.isArray((payload as {universities?:unknown}).universities)?(payload as {universities:unknown[]}).universities:[]);
 const found=new Map<string,VerifiedUniversityLocation>();
 for(const value of rows){if(!value||typeof value!=='object')continue;const row=value as Row;const id=text(row.id),name=text(row.official_name??row.name),countryCode=text(row.country_code??row.countryCode)?.toUpperCase(),source=httpsUrl(row.coordinate_source_url??row.location_source_url),verification=row.verification_status,lastVerified=text(row.coordinate_verified_at??row.location_verified_at);const latitude=finite(row.latitude),longitude=finite(row.longitude);
  if(!id||!name||!countryCode||!source||verification!=='officially_verified'||!lastVerified||!Number.isFinite(Date.parse(lastVerified))||!Number.isFinite(latitude)||!Number.isFinite(longitude)||latitude < -90||latitude > 90||longitude < -180||longitude > 180)continue;
  if(!found.has(id))found.set(id,{id,name,countryCode,city:text(row.city),latitude,longitude,officialSourceUrl:source,verificationStatus:'officially_verified',lastVerifiedAt:lastVerified});
 }
 return [...found.values()].sort((a,b)=>a.name.localeCompare(b.name));
}
