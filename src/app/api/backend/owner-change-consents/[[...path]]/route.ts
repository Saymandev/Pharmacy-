import {cookies} from 'next/headers';
import {isSameOriginRequest} from '@/lib/server/request-security';
import {ownerChangeConsentTarget} from '@/lib/server/owner-change-consent-policy';
import {validOwnerConsentAction} from '@/features/platform/owner-change-consent-policy';
type Context={params:Promise<{path?:string[]}>};const noStore={'Cache-Control':'no-store'};
async function proxy(req:Request,context:Context){const {path=[]}=await context.params,target=ownerChangeConsentTarget(path,req.method);
 if(!target)return Response.json({success:false,message:'Owner consent unavailable'},{status:404,headers:noStore});
 // Normal same-origin browser GETs do not send Origin. Keep the CSRF origin gate on writes.
 if(req.method!=='GET'&&!isSameOriginRequest(req))return Response.json({success:false,message:'Request origin could not be verified.'},{status:403,headers:noStore});
 const token=(await cookies()).get('pharmacy_access')?.value;if(!token)return Response.json({success:false,message:'Sign in to review your consent.'},{status:401,headers:noStore});
 let body:string|undefined;if(req.method==='POST'){try{body=await req.text();if(new URL(req.url).search||req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||new TextEncoder().encode(body).byteLength>2048||!validOwnerConsentAction(JSON.parse(body)))throw new Error('Invalid consent');}catch{return Response.json({success:false,message:'Invalid owner consent request'},{status:422,headers:noStore});}}
 else if(new URL(req.url).search)return Response.json({success:false,message:'Invalid owner consent request'},{status:422,headers:noStore});
 try{const r=await fetch(target,{method:req.method,headers:{Authorization:`Bearer ${token}`,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},body,cache:'no-store',redirect:'error',signal:AbortSignal.any([req.signal,AbortSignal.timeout(15000)])});return new Response(r.body,{status:r.status,headers:{...noStore,'Content-Type':r.headers.get('content-type')??'application/json'}});}catch{return Response.json({success:false,message:'Owner consent server unavailable'},{status:502,headers:noStore});}
}
export const GET=proxy;export const POST=proxy;export const PATCH=proxy;export const DELETE=proxy;
