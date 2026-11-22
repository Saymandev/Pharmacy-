import {cookies} from 'next/headers';
import {isSameOriginRequest} from '@/lib/server/request-security';
import {ownerPasswordConfirmationTarget,validOwnerPasswordCommand} from '@/lib/server/owner-password-confirm-policy';
type Context={params:Promise<{requestId:string}>};const noStore={'Cache-Control':'no-store'};
export async function POST(request:Request,{params}:Context){
 const {requestId}=await params,target=ownerPasswordConfirmationTarget(requestId);
 if(!target)return Response.json({success:false,message:'Password confirmation unavailable.'},{status:404,headers:noStore});
 if(!isSameOriginRequest(request))return Response.json({success:false,message:'Request origin could not be verified.'},{status:403,headers:noStore});
 if(new URL(request.url).search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return Response.json({success:false,message:'Invalid password confirmation.'},{status:422,headers:noStore});
 const token=(await cookies()).get('pharmacy_access')?.value;
 if(!token)return Response.json({success:false,message:'Sign in again.'},{status:401,headers:noStore});
 let body:string;try{body=await request.text();if(Buffer.byteLength(body)>1024||!validOwnerPasswordCommand(JSON.parse(body)))throw Error('Invalid');}catch{return Response.json({success:false,message:'Invalid password confirmation.'},{status:422,headers:noStore});}
 try{const result=await fetch(target,{method:'POST',headers:{Authorization:`Bearer ${token}`,Accept:'application/json','Content-Type':'application/json'},body,cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)])});return new Response(result.body,{status:result.status,headers:{...noStore,'Content-Type':'application/json'}});}catch{return Response.json({success:false,message:'Identity service unavailable.'},{status:502,headers:noStore});}
}
