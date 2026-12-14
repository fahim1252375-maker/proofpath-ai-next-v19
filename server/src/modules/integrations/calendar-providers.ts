import type { CalendarEvent, CalendarProvider, CalendarProviderAdapter, CalendarRemoteEvent } from './calendar-adapter.js';

type FetchLike=(input:string|URL,init?:RequestInit)=>Promise<Response>;

export class CalendarProviderError extends Error{
  constructor(public readonly provider:CalendarProvider,public readonly status:number,public readonly code:'CALENDAR_PROVIDER_UNAVAILABLE'|'CALENDAR_PROVIDER_REJECTED'){
    super('Calendar provider request failed.');this.name='CalendarProviderError';
  }
}

function eventBody(event:CalendarEvent,provider:CalendarProvider,creating:boolean){
  if(provider==='google'){
    const id=event.idempotencyKey.replace(/[^a-v0-9]/g,'').slice(0,64);
    return{ ...(creating?{id}:{}),summary:event.summary,description:event.description,
      ...(event.allDay?{start:{date:event.startsAt.slice(0,10)},end:{date:event.endsAt.slice(0,10)}}:{start:{dateTime:event.startsAt,timeZone:event.timeZone},end:{dateTime:event.endsAt,timeZone:event.timeZone}}) };
  }
  return{subject:event.summary,body:{contentType:'text',content:event.description},
    ...(event.allDay?{isAllDay:true,start:{dateTime:event.startsAt.slice(0,10)+'T00:00:00',timeZone:event.timeZone},end:{dateTime:event.endsAt.slice(0,10)+'T00:00:00',timeZone:event.timeZone}}:{start:{dateTime:event.startsAt,timeZone:event.timeZone},end:{dateTime:event.endsAt,timeZone:event.timeZone}}),
    ...(creating?{transactionId:event.idempotencyKey}:{})};
}

function eventEndpoint(provider:CalendarProvider,calendarId:string){
  return provider==='google'?`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId||'primary')}/events`:'https://graph.microsoft.com/v1.0/me/events';
}

async function providerRequest(provider:CalendarProvider,fetchImpl:FetchLike,url:string,method:string,token:string,body?:unknown){
  try{
    const response=await fetchImpl(url,{method,headers:{authorization:`Bearer ${token}`,'content-type':'application/json',accept:'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new CalendarProviderError(provider,response.status,response.status===401?'CALENDAR_PROVIDER_REJECTED':'CALENDAR_PROVIDER_UNAVAILABLE');
    if(response.status===204)return{};
    return await response.json() as Record<string,unknown>;
  }catch(error){if(error instanceof CalendarProviderError)throw error;throw new CalendarProviderError(provider,0,'CALENDAR_PROVIDER_UNAVAILABLE');}
}

export function createCalendarProviderAdapter(provider:CalendarProvider,fetchImpl:FetchLike=fetch):CalendarProviderAdapter{
  const apiBase=provider==='google'?'https://www.googleapis.com/calendar/v3/calendars':'https://graph.microsoft.com/v1.0';
  return{
    provider,
    async create({accessToken,calendarId,event}){
      try{
        const response=await providerRequest(provider,fetchImpl,eventEndpoint(provider,calendarId),'POST',accessToken,eventBody(event,provider,true));
        return{externalEventId:typeof response.id==='string'?response.id:event.idempotencyKey,status:'created'};
      }catch(error){
        if(provider==='google'&&error instanceof CalendarProviderError&&error.status===409)return{externalEventId:event.idempotencyKey.replace(/[^a-v0-9]/g,'').slice(0,64),status:'created'};
        throw error;
      }
    },
    async update({accessToken,calendarId,externalEventId,event}){
      const url=provider==='google'?`${apiBase}/${encodeURIComponent(calendarId||'primary')}/events/${encodeURIComponent(externalEventId)}`:`${apiBase}/me/events/${encodeURIComponent(externalEventId)}`;
      const response=await providerRequest(provider,fetchImpl,url,'PATCH',accessToken,eventBody(event,provider,false));
      return{externalEventId:typeof response.id==='string'?response.id:externalEventId,status:'updated'};
    },
    async delete({accessToken,calendarId,externalEventId}){
      const url=provider==='google'?`${apiBase}/${encodeURIComponent(calendarId||'primary')}/events/${encodeURIComponent(externalEventId)}`:`${apiBase}/me/events/${encodeURIComponent(externalEventId)}`;
      try{await providerRequest(provider,fetchImpl,url,'DELETE',accessToken);}
      catch(error){if(!(error instanceof CalendarProviderError&&error.status===404))throw error;}
      return{externalEventId,status:'deleted'} as CalendarRemoteEvent;
    },
  };
}
