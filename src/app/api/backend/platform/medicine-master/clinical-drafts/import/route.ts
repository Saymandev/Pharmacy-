import {cookies} from 'next/headers';
import {platformTarget} from '@/lib/server/platform-policy';
import {isSameOriginRequest} from '@/lib/server/request-security';

export const runtime='nodejs';
export const maxDuration=300;
const noStore={'Cache-Control':'no-store'};

export async function POST(request:Request){
  const target=platformTarget(['medicine-master','clinical-drafts','import'],'POST');
  if(!target)return Response.json({success:false,message:'Clinical import is unavailable.'},{status:404,headers:noStore});
  if(!isSameOriginRequest(request))return Response.json({success:false,message:'Request origin could not be verified.'},{status:403,headers:noStore});
  const token=(await cookies()).get('pharmacy_access')?.value;
  if(!token)return Response.json({success:false,message:'Sign in to continue.'},{status:401,headers:noStore});
  try{
    const incoming=await request.formData();
    const file=incoming.get('draftFile'),mode=incoming.get('mode'),reason=incoming.get('reason');
    if(!(file instanceof File)||file.size<80||file.size>10*1024*1024||!['preview','import'].includes(String(mode))||
       (reason!==null&&(typeof reason!=='string'||reason.length>1000)))
      return Response.json({success:false,message:'Choose a review JSON under 10 MB with a valid action.'},{status:422,headers:noStore});
    const outbound=new FormData();outbound.set('draftFile',file,file.name);outbound.set('mode',String(mode));
    if(typeof reason==='string'&&reason.trim())outbound.set('reason',reason.trim());
    const upstream=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},
      body:outbound,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(240000)});
    return new Response(upstream.body,{status:upstream.status,headers:{...noStore,
      'Content-Type':upstream.headers.get('content-type')??'application/json'}});
  }catch{
    return Response.json({success:false,message:'Clinical import timed out or is unavailable.'},{status:502,headers:noStore});
  }
}
