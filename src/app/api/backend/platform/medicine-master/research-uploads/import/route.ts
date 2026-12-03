import {cookies} from 'next/headers';
import {platformTarget} from '@/lib/server/platform-policy';
import {isSameOriginRequest} from '@/lib/server/request-security';
export const runtime='nodejs';
export const maxDuration=300;
const noStore={'Cache-Control':'no-store'};
export async function POST(request:Request){
 const target=platformTarget(['medicine-master','research-uploads','import'],'POST');
 if(!target)return Response.json({success:false,message:'Research import unavailable.'},{status:404,headers:noStore});
 if(!isSameOriginRequest(request))return Response.json({success:false,message:'Invalid request origin.'},{status:403,headers:noStore});
 const token=(await cookies()).get('pharmacy_access')?.value;
 if(!token)return Response.json({success:false,message:'Sign in first.'},{status:401,headers:noStore});
 try{
  const incoming=await request.formData(),archive=incoming.get('archive'),mode=incoming.get('mode'),type=incoming.get('type'),digest=incoming.get('sourceSha256'),reason=incoming.get('reason');
  if(!(archive instanceof File)||archive.size<22||archive.size>10*1024*1024||!['bangla','clinical'].includes(String(type))||!['preview','import'].includes(String(mode))||(mode==='import'&&(typeof digest!=='string'||!/^[a-f0-9]{64}$/.test(digest)))||(reason!==null&&(typeof reason!=='string'||reason.length>1000)))return Response.json({success:false,message:'Choose a valid research ZIP under 10 MB and preview first.'},{status:422,headers:noStore});
  const form=new FormData();form.set('archive',archive,archive.name);form.set('type',String(type));form.set('mode',String(mode));if(typeof digest==='string')form.set('sourceSha256',digest);if(typeof reason==='string'&&reason.trim())form.set('reason',reason.trim());
  const upstream=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},body:form,cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(240000)])});
  return new Response(upstream.body,{status:upstream.status,headers:{...noStore,'Content-Type':upstream.headers.get('content-type')??'application/json'}});
 }catch{return Response.json({success:false,message:'Research ZIP import unavailable or timed out.'},{status:502,headers:noStore});}
}
