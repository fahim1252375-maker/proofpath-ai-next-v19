import { describe,expect,it,vi } from 'vitest';
import { mapPathfinderTaskToCalendarEvent } from '../src/modules/integrations/calendar-adapter.js';
import { CalendarProviderError,createCalendarProviderAdapter } from '../src/modules/integrations/calendar-providers.js';

const event=mapPathfinderTaskToCalendarEvent({userId:'student-1',taskId:'task-1',dueDate:'2027-01-03'});

describe('calendar API adapters',()=>{
  it('exports a due date as a generic all-day event without the private task title',()=>{
    expect(event).toMatchObject({summary:'ProofPath task deadline',description:'A private task deadline from your ProofPath workspace.',allDay:true,startsAt:'2027-01-03T00:00:00.000Z',endsAt:'2027-01-04T00:00:00.000Z'});
    expect(JSON.stringify(event)).not.toContain('task-1');
    expect(()=>mapPathfinderTaskToCalendarEvent({userId:'student-1',taskId:'task-1',dueDate:'2027-02-30'})).toThrow('Calendar task date is invalid.');
  });

  it('creates, updates and deletes Google events with stable create IDs only',async()=>{
    const calls:Array<{url:string;method:string;body?:Record<string,unknown>}>=[];
    const fetchMock=vi.fn(async(input:string|URL,init?:RequestInit)=>{calls.push({url:String(input),method:init?.method??'GET',body:init?.body?JSON.parse(String(init.body)):undefined});if(init?.method==='DELETE')return new Response(null,{status:204});return new Response(JSON.stringify({id:'google-event-1'}),{status:200,headers:{'content-type':'application/json'}});});
    const adapter=createCalendarProviderAdapter('google',fetchMock);
    const created=await adapter.create({accessToken:'synthetic-access-token',calendarId:'primary',event});
    const updated=await adapter.update({accessToken:'synthetic-access-token',calendarId:'primary',externalEventId:created.externalEventId,event});
    const deleted=await adapter.delete({accessToken:'synthetic-access-token',calendarId:'primary',externalEventId:created.externalEventId});
    expect(created.status).toBe('created');expect(updated.status).toBe('updated');expect(deleted.status).toBe('deleted');
    expect(calls.map(call=>call.method)).toEqual(['POST','PATCH','DELETE']);
    expect(calls[0].url).toContain('www.googleapis.com/calendar/v3/calendars/primary/events');
    expect(calls[0].body).toMatchObject({id:event.idempotencyKey,summary:'ProofPath task deadline',start:{date:'2027-01-03'},end:{date:'2027-01-04'}});
    expect(calls[1].body).not.toHaveProperty('id');
    expect(calls.every(call=>call.method==='DELETE'||call.url.startsWith('https://www.googleapis.com/'))).toBe(true);
  });

  it('uses Microsoft Graph all-day and transaction identifiers only when creating',async()=>{
    const calls:Array<{method:string;body?:Record<string,unknown>}>=[];
    const fetchMock=vi.fn(async(_input:string|URL,init?:RequestInit)=>{calls.push({method:init?.method??'GET',body:init?.body?JSON.parse(String(init.body)):undefined});return new Response(JSON.stringify({id:'outlook-event-1'}),{status:200,headers:{'content-type':'application/json'}});});
    const adapter=createCalendarProviderAdapter('outlook',fetchMock);
    await adapter.create({accessToken:'synthetic-access-token',calendarId:'primary',event});
    await adapter.update({accessToken:'synthetic-access-token',calendarId:'primary',externalEventId:'outlook-event-1',event});
    expect(calls[0].method).toBe('POST');expect(calls[0].body).toMatchObject({isAllDay:true,transactionId:event.idempotencyKey,start:{dateTime:'2027-01-03T00:00:00',timeZone:'UTC'},end:{dateTime:'2027-01-04T00:00:00',timeZone:'UTC'}});
    expect(calls[1].method).toBe('PATCH');expect(calls[1].body).not.toHaveProperty('transactionId');
  });

  it('returns a generic authorization error without embedding provider response data',async()=>{
    const adapter=createCalendarProviderAdapter('google',async()=>new Response('private provider diagnostic token', {status:401}));
    await expect(adapter.create({accessToken:'synthetic-access-token',calendarId:'primary',event})).rejects.toMatchObject({code:'CALENDAR_PROVIDER_REJECTED'} satisfies Partial<CalendarProviderError>);
    await expect(adapter.create({accessToken:'synthetic-access-token',calendarId:'primary',event})).rejects.toThrow('Calendar provider request failed.');
  });
});
