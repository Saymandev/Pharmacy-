import {cookies} from 'next/headers';
import {isSameOriginRequest} from '@/lib/server/request-security';
import {ownerTransferNoticeTarget} from '@/lib/server/owner-transfer-notice-policy';

type Context={params:Promise<{path?:string[]}>};
const noStore={'Cache-Control':'no-store'};
async function proxy(req:Request,context:Context){
 const {path=[]}=await context.params,target=ownerTransferNoticeTarget(path,req.method);
 if(!target||new URL(req.url).search)return Response.json({success:false,message:'Owner transfer notices unavailable'},{status:404,headers:noStore});
 if(req.method==='POST'&&!isSameOriginRequest(req))return Response.json({success:false,message:'Request origin could not be verified'},{status:403,headers:noStore});
 const token=(await cookies()).get('pharmacy_access')?.value;
 if(!token)return Response.json({success:false,message:'Sign in to review owner transfer notices'},{status:401,headers:noStore});
 let body:string|undefined;
 if(req.method==='POST'){
  try{
   body=await req.text();
   if(req.headers.get('content-type')?.split(';')[0].trim()!=='application/json'||body.length>16||body.trim()!=='{}')throw Error();
  }catch{return Response.json({success:false,message:'Invalid socket request'},{status:422,headers:noStore});}
 }
 try{
  const response=await fetch(target,{method:req.method,headers:{Authorization:`Bearer ${token}`,Accept:'application/json',...(body?{'Content-Type':'application/json'}:{})},body,cache:'no-store',redirect:'error',signal:AbortSignal.any([req.signal,AbortSignal.timeout(12000)])});
  return new Response(response.body,{status:response.status,headers:{...noStore,'Content-Type':response.headers.get('content-type')??'application/json'}});
 }catch{return Response.json({success:false,message:'Owner transfer notice service is unavailable'},{status:502,headers:noStore});}
}
export const GET=proxy;export const POST=proxy;
