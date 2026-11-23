import {isSameOriginRequest} from '@/lib/server/request-security';
import {ownerPasswordConfirmationTarget} from '@/lib/server/owner-password-confirm-policy';

const headers={'Cache-Control':'no-store'};
const fail=(status:number,message:string)=>Response.json({success:false,message},{status,headers});

export async function POST(request:Request,{params}:{params:Promise<{action:string}>}){
 const {action}=await params;
 const initial=action.startsWith('initial-');
 const step=initial?action.slice('initial-'.length):action;
 if(step!=='start'&&step!=='complete')return fail(404,'Registration unavailable.');
 const identityUrl=ownerPasswordConfirmationTarget('registration',initial?{
  enabled:process.env.OWNER_INVITATION_PREVIEW_ENABLED,
  base:process.env.OWNER_INVITATION_BACKEND_API_URL,
 }:undefined);
 if(!identityUrl)return fail(404,'Registration unavailable.');
 if(!isSameOriginRequest(request))return fail(403,'Request origin could not be verified.');
 if(new URL(request.url).search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json'){
  return fail(422,'Invalid registration request.');
 }
 const target=new URL(identityUrl);
 target.pathname=target.pathname.replace(/\/auth\/owner-transfers\/registration\/password-confirm$/,(initial?'/initial-owner-registration/':'/owner-self-service/registration/')+step);
 try{
  const body=await request.text();
  if(Buffer.byteLength(body)>2048)return fail(422,'Invalid registration request.');
  const result=await fetch(target,{method:'POST',headers:{'Content-Type':'application/json'},body,
   cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});
  return new Response(result.body,{status:result.status,headers:{...headers,'Content-Type':'application/json'}});
 }catch{return fail(502,'Registration service unavailable.');}
}
