import {cookies} from 'next/headers';
import {platformTarget} from '@/lib/server/platform-policy';
import {isSameOriginRequest} from '@/lib/server/request-security';

export const runtime='nodejs';
export const maxDuration=300;
const noStore={'Cache-Control':'no-store'};

export async function POST(request:Request){
  const target=platformTarget(['medicine-master','import'],'POST');
  if(!target)return Response.json({success:false,message:'Medicine import is unavailable.'},{status:404,headers:noStore});
  if(!isSameOriginRequest(request))return Response.json({success:false,message:'Request origin could not be verified.'},{status:403,headers:noStore});
  const token=(await cookies()).get('pharmacy_access')?.value;
  if(!token)return Response.json({success:false,message:'Sign in to continue.'},{status:401,headers:noStore});
  try{
    const incoming=await request.formData(),archive=incoming.get('archive'),evidence=incoming.get('rightsDocument');
    const mode=incoming.get('mode');
    if(!(archive instanceof File)||archive.size>10*1024*1024||archive.size<100||
       (mode!=='preview'&&mode!=='import'))
      return Response.json({success:false,message:'Choose a valid ZIP and import action.'},{status:422,headers:noStore});
    const outbound=new FormData();
    outbound.append('archive',archive,archive.name);
    outbound.set('mode',mode);
    if(mode==='import'){
      const reason=incoming.get('reason'),rights=incoming.get('confirmInternalOnly');
      if((evidence!==null&&(!(evidence instanceof File)||evidence.size>2*1024*1024||evidence.size<50))||
         typeof reason!=='string'||reason.trim().length<10||reason.length>1000||rights!=='true')
        return Response.json({success:false,message:'Internal-only confirmation and audit reason are required; optional proof must be a valid file up to 2 MB.'},{status:422,headers:noStore});
      if(evidence instanceof File)outbound.append('rightsDocument',evidence,evidence.name);
      outbound.set('reason',reason.trim());
      outbound.set('confirmInternalOnly','true');
    }
    const upstream=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${token}`,Accept:'application/json'},
      body:outbound,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(240000)});
    return new Response(upstream.body,{status:upstream.status,headers:{...noStore,
      'Content-Type':upstream.headers.get('content-type')??'application/json'}});
  }catch{
    return Response.json({success:false,message:'Medicine import service timed out or is unavailable.'},{status:502,headers:noStore});
  }
}
