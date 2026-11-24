import {cookies} from 'next/headers';
import {isSameOriginRequest} from '@/lib/server/request-security';
import {platformTarget} from '@/lib/server/platform-policy';

const headers={'Cache-Control':'no-store'};
const fail=(status:number,message:string)=>Response.json({success:false,message},{status,headers});

export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const base=platformTarget(['session'],'GET');
 if(!base||process.env.PLATFORM_ADMIN_WRITES_ENABLED!=='true'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id)){
  return fail(404,'Global Super Admin changes unavailable.');
 }
 if(!isSameOriginRequest(request))return fail(403,'Request origin could not be verified.');
 if(new URL(request.url).search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'){
  return fail(422,'Invalid Global Super Admin request.');
 }
 const access=(await cookies()).get('pharmacy_access')?.value;
 if(!access)return fail(401,'Sign in to continue.');
 try{
  const body=await request.text();
  if(Buffer.byteLength(body)>1600)return fail(422,'Invalid Global Super Admin request.');
  const value:unknown=JSON.parse(body);
  if(!value||typeof value!=='object'||Object.keys(value).length!==4||
    !('appoint' in value)||typeof value.appoint!=='boolean'||
    !('currentPassword' in value)||typeof value.currentPassword!=='string'||!value.currentPassword||
    Buffer.byteLength(value.currentPassword)>72||
    !('reason' in value)||typeof value.reason!=='string'||value.reason.trim().length<5||value.reason.length>1000||
    !('expectedUpdatedAt' in value)||typeof value.expectedUpdatedAt!=='string'||!Number.isFinite(Date.parse(value.expectedUpdatedAt))){
   return fail(422,'Invalid Global Super Admin request.');
  }
  const target=new URL(base);
  target.pathname=target.pathname.replace(/\/platform\/session$/,'/auth/global-admin/'+encodeURIComponent(id));
  const result=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${access}`,'Content-Type':'application/json'},body,
   cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});
  return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
 }catch{return fail(502,'Administrator change could not be confirmed. Recheck access.');}
}
