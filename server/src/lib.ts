import type { NextFunction, Request, Response } from 'express';
import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import type { QueryResultRow } from 'pg';

export const scrypt = promisify(scryptCallback);
export const sha256 = (value:string) => createHash('sha256').update(value).digest('hex');
export const randomToken = (bytes=32) => randomBytes(bytes).toString('base64url');
export async function hashPassword(password:string) { const salt=randomToken(16); const result=await scrypt(password,salt,64) as Buffer; return `scrypt$${salt}$${result.toString('hex')}`; }
export async function verifyPassword(password:string,stored:string) { const [,salt,hash]=stored.split('$'); if(!salt||!hash)return false; const derived=await scrypt(password,salt,64) as Buffer; const expected=Buffer.from(hash,'hex'); return expected.length===derived.length&&timingSafeEqual(expected,derived); }
export async function query<T extends QueryResultRow=QueryResultRow>(strings:TemplateStringsArray,...values:unknown[]):Promise<T[]> { const query=sql(strings,...values as never[]); const result=await db.execute(query); return result.rows as T[]; }
export function asyncRoute(fn:(req:Request,res:Response,next:NextFunction)=>unknown) { return (req:Request,res:Response,next:NextFunction)=>Promise.resolve(fn(req,res,next)).catch(next); }
export function badRequest(message:string){return Object.assign(new Error(message),{status:400});}
export function notFound(message='Not found'){return Object.assign(new Error(message),{status:404});}
export function forbidden(message='Forbidden'){return Object.assign(new Error(message),{status:403});}
export function requireUuid(value:unknown){if(typeof value!=='string'||! /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))throw badRequest('Invalid identifier');return value;}
export function constantEqual(a:string,b:string){const aa=Buffer.from(a),bb=Buffer.from(b);return aa.length===bb.length&&timingSafeEqual(aa,bb);}
