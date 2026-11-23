import {cookies} from 'next/headers';
import {platformTarget} from '@/lib/server/platform-policy';
import {isSameOriginRequest} from '@/lib/server/request-security';

const headers={'Cache-Control':'no-store'};
const fail=(status:number,message:string)=>Response.json({success:false,message},{status,headers});

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const base=platformTarget(['session'],'GET');
 if(!base||!/^[0-9a-f-]{36}$/i.test(id))return fail(404,'Invitation unavailable.');
 if(!isSameOriginRequest(request))return fail(403,'Request origin could not be verified.');
 if(new URL(request.url).search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'){
  return fail(422,'Invalid invitation request.');
 }
 const access=(await cookies()).get('pharmacy_access')?.value;
 if(!access)return fail(401,'Sign in to review this invitation.');
 try{
  const body=await request.text();
  if(Buffer.byteLength(body)>128)return fail(422,'Invalid invitation request.');
  const value:unknown=JSON.parse(body);
  if(!value||typeof value!=='object'||Object.keys(value).length!==1||!('confirm' in value)||typeof value.confirm!=='boolean'){
   return fail(422,'Invalid invitation request.');
  }
  const target=new URL(base);
  target.pathname=target.pathname.replace(/\/platform\/session$/,'/auth/operator-invitations/'+id);
  const result=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},body,
   cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});
  return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
 }catch{return fail(502,'Invitation service unavailable.');}
}
