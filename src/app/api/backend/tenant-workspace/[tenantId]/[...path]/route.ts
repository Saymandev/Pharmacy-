import {validHrBody,type HrKind,type HrAction} from '@/features/shops/hr-contract';
import { cookies } from 'next/headers';
import {validInviteBody} from '@/features/shops/team-invitation-policy';
import {validTeamBody} from '@/features/shops/team-policy';
import {readPrivateMediaUpload,privateMediaHeaders} from '@/lib/server/private-media-proxy';
import {validMediaMutation} from '@/features/shops/media-policy';
import {validBillingRequest} from '@/features/shops/billing-portal-policy';
import {readRequestProofUpload,privateRequestProofResponse} from '@/lib/server/billing-request-proof-proxy';
import {validCustomizationBody} from '@/features/shops/customization-policy';
import { tenantWorkspaceTarget,validMedicineProxyBody,validStockProxyBody,validBulkProxyBody,validMasterBody,validSupplierBody,validPurchaseBody,validPurchaseStatusBody,validSupplierPayment,validReturnBody } from '@/lib/server/tenant-workspace-policy';
import { isSameOriginRequest } from '@/lib/server/request-security';
import {validRegisterBody} from '@/features/shops/register-policy';
import {validPosBody} from '@/features/shops/tenant-pos-policy';
import {validPendingSaleBody} from '@/features/shops/pending-sale-policy';
import {validPosDraftBody} from '@/features/shops/pos-draft-policy';
import {validFinanceAccountProfile,validFinanceMovement,validFinancePosting} from '@/features/shops/finance-posting-policy';
import {validShopProfile} from '@/features/shops/shop-profile-policy';
import {validShopTaxSave} from '@/features/shops/shop-tax-policy';
import {validCustomerProfile,validAdvanceBody} from '@/features/shops/customer-policy';
import {validSaleReturnBody,validSaleReturnStatus} from '@/features/shops/sale-return-policy';
import {validMasterAccessRequestInput,validMasterAttachInput} from '@/features/medicine-master/contract';

type Context={params:Promise<{tenantId:string;path:string[]}>};
const validQuoteInput=(v:unknown)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===1&&'planVersionId'in v&&typeof v.planVersionId==='string'&&/^[0-9a-f-]{36}$/i.test(v.planVersionId);
const noStore={'Cache-Control':'no-store'};
async function proxy(request:Request,context:Context){
  const mutating=['POST','PATCH','DELETE'].includes(request.method);
  if(mutating&&!isSameOriginRequest(request))return Response.json({success:false,message:'Request origin could not be verified.'},{status:403,headers:noStore});
  const {tenantId,path}=await context.params,target=tenantWorkspaceTarget(tenantId,path,request.method);
  if(!target)return Response.json({success:false,message:'Shop workspace is not available.'},{status:404,headers:noStore});
  if(path[0]==='settings'&&path[1]==='pos'){
    const query=new URL(request.url).searchParams;
    if(query.size!==1||!query.has('branchId')||!/^[0-9a-f-]{36}$/i.test(query.get('branchId')??''))return Response.json({success:false,message:'Invalid shop tax branch.'},{status:422,headers:noStore});
  }
  if(path[0]==='settings'&&path[1]==='tax'&&new URL(request.url).search)return Response.json({success:false,message:'Unexpected shop tax query.'},{status:422,headers:noStore});
  const token=(await cookies()).get('pharmacy_access')?.value;
  if(!token)return Response.json({success:false,message:'Sign in to open your shop.'},{status:401,headers:noStore});
  const preview=path[0]==='pharmacy'&&path[1]==='medicines'&&path[2]==='import-preview';
  const mediaUpload=path[0]==='media'&&path[1]==='upload-multiple',mediaContent=path[0]==='media'&&path[2]==='content';
  if(mediaContent&&new URL(request.url).search)return Response.json({success:false,message:'Invalid private file query.'},{status:422,headers:noStore});
  const requestProofUpload=path[0]==='billing'&&path[1]==='requests'&&path[3]==='proofs'&&request.method==='POST',requestProofDownload=path[0]==='billing'&&path[1]==='request-proofs';
  if(path[0]==='billing'&&path.length>2&&new URL(request.url).search)return Response.json({success:false,message:'Invalid proof query.'},{status:422,headers:noStore});
  let body:string|FormData|ArrayBuffer|undefined;
  const headers:Record<string,string>={Authorization:`Bearer ${token}`,'X-Tenant-Id':target.tenantId,Accept:'application/json'};
  if(mutating){
    if(requestProofUpload){
      const proof=await readRequestProofUpload(request).catch(()=>null);if(!proof)return Response.json({success:false,message:'Attach a PDF, PNG or JPEG of at most 1 MB'},{status:422,headers:noStore});body=proof.body;Object.assign(headers,proof.headers);
    }else if(mediaUpload){
      const key=request.headers.get('idempotency-key');if(!key||!/^[A-Za-z0-9_-]{16,128}$/.test(key))return Response.json({success:false,message:'A valid upload key is required.'},{status:422,headers:noStore});
      const form=await readPrivateMediaUpload(request).catch(()=>null);if(!form)return Response.json({success:false,message:'Choose 1–5 PNG, JPEG, GIF, WebP or PDF files. Maximum 5 MB each and 10 MB total.'},{status:422,headers:noStore});body=form;headers['Idempotency-Key']=key;
    }else if(preview){
      if(new URL(request.url).search)return Response.json({success:false,message:'Invalid preview request.'},{status:422,headers:noStore});
      try{const form=await request.formData(),entries=[...form.entries()];if(entries.length!==1||entries[0][0]!=='file'||!(entries[0][1] instanceof File)||entries[0][1].size>1024*1024||!/\.csv$|\.xlsx$/i.test(entries[0][1].name))throw new Error('Invalid file');body=form;}
      catch{return Response.json({success:false,message:'Choose one CSV or XLSX file up to 1 MB.'},{status:422,headers:noStore});}
    }else{
    const key=request.headers.get('idempotency-key');
    if(!key||!/^[A-Za-z0-9_-]{16,128}$/.test(key)||new URL(request.url).search||request.headers.get('content-type')?.split(';')[0].trim()!=='application/json')return Response.json({success:false,message:'A JSON body and valid save key are required.'},{status:422,headers:noStore});
    const bulk=['import','bulk-price-update'].includes(path[2]),limit=bulk?262144:32768;
    if(path[0]==='hr'){
      try{body=await request.text();const action:HrAction=path[3]==='decision'?'decision':path[3]==='membership'?'membership':request.method==='POST'?'create':request.method==='DELETE'?'delete':'update';if(new TextEncoder().encode(body).byteLength>8192||!validHrBody(JSON.parse(body),path[1] as HrKind,action))throw new Error('Invalid HR fields');}catch{return Response.json({success:false,message:'Check the HR fields'},{status:422,headers:noStore});}headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='pharmacy'&&path[1]==='medicine-master'){
      try{body=await request.text();const value=JSON.parse(body);if(new TextEncoder().encode(body).byteLength>4096||!(path[2]==='attach'?validMasterAttachInput(value):path[2]==='sync-bangla'?!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1&&value.confirmed===true:validMasterAccessRequestInput(value)))throw new Error('Invalid reference request');}
      catch{return Response.json({success:false,message:'Check the medicine reference request.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='team'){
      try{body=await request.text();const kind=path[1]==='members'?(path[3]==='access'?'member.access':'member.status'):request.method==='POST'?'role.create':request.method==='PATCH'?'role.update':'role.delete';if(new TextEncoder().encode(body).byteLength>32768||!(path[1]==='invitations'?(path.length===2?validInviteBody(JSON.parse(body)):!!JSON.parse(body)&&typeof JSON.parse(body)==='object'&&!Array.isArray(JSON.parse(body))&&Object.keys(JSON.parse(body)).length===0):validTeamBody(JSON.parse(body),kind)))throw new Error('Invalid team fields');}catch{return Response.json({success:false,message:'Invalid team access fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='media'){
      try{body=await request.text();const value=JSON.parse(body);if(new TextEncoder().encode(body).byteLength>4096||!(path[1]==='uploads'?!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===0:validMediaMutation(value,request.method==='PATCH'?'rename':request.method==='DELETE'?'trash':'restore')))throw new Error('Invalid media fields');}catch{return Response.json({success:false,message:'Invalid media fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='billing'){
      try{body=await request.text();if(new TextEncoder().encode(body).byteLength>4096||!(path[1]==='change-quotes'?validQuoteInput(JSON.parse(body)):validBillingRequest(JSON.parse(body))))throw new Error('Invalid billing request');}catch{return Response.json({success:false,message:'Invalid billing request fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='settings'&&path[1]==='shop-profile'){
      try{body=await request.text();if(body.length>4096||!validShopProfile(JSON.parse(body)))throw new Error('Invalid profile');}
      catch{return Response.json({success:false,message:'Invalid shop profile fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='settings'&&path[1]==='tax'){
      try{body=await request.text();if(new TextEncoder().encode(body).byteLength>4096||!validShopTaxSave(JSON.parse(body)))throw new Error('Invalid tax');}catch{return Response.json({success:false,message:'Invalid tax settings. Check the rate and exclusive pricing.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='settings'){
      try{body=await request.text();if(new TextEncoder().encode(body).byteLength>4096||!validCustomizationBody(JSON.parse(body),path[2]==='restore'))throw new Error('Invalid customization');}catch{return Response.json({success:false,message:'Invalid customization fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='communication'||path[0]==='auth'){
      try{
        body=await request.text();
        if(body.length>64||!/^\s*\{\s*\}\s*$/.test(body))throw new Error('Invalid notification payload');
      }catch{return Response.json({success:false,message:'Invalid notification request.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';
    }else if(path[0]==='finance'){
      try{
        body=await request.text();
        if(new TextEncoder().encode(body).byteLength>8192)throw new Error('Finance form is too large');
        const value=JSON.parse(body);
        const valid=path[1]==='accounts'?validFinanceAccountProfile(value,request.method==='POST'):path[1]==='transactions'?validFinanceMovement(value,path[2]==='transfer'?'transfer':'withdraw'):validFinancePosting(value);
        if(!valid)throw new Error('Invalid finance posting');
      }
      catch{return Response.json({success:false,message:'Invalid finance posting fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='customers'){
      try{body=await request.text();if(new TextEncoder().encode(body).byteLength>limit||!(path.length===3?validAdvanceBody(JSON.parse(body)):validCustomerProfile(JSON.parse(body),request.method==='PATCH')))throw new Error('Invalid customer');}
      catch{return Response.json({success:false,message:'Invalid customer fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='sale-returns'){
      try{body=await request.text();const value=JSON.parse(body);if(new TextEncoder().encode(body).byteLength>limit||!(path[2]==='refunds'?validSupplierPayment(value):path[2]==='status'?validSaleReturnStatus(value):validSaleReturnBody(value)))throw new Error('Invalid return');}
      catch{return Response.json({success:false,message:'Invalid sale return fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else if(path[0]==='sales'){
      try{body=await request.text();if(new TextEncoder().encode(body).byteLength>limit||!(path[2]==='status'?validPendingSaleBody(JSON.parse(body)):path.length===3?validSupplierPayment(JSON.parse(body)):validPosBody(JSON.parse(body))||validPosDraftBody(JSON.parse(body))))throw new Error('Invalid sale');}
      catch{return Response.json({success:false,message:'Invalid sale fields.'},{status:422,headers:noStore});}
      headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }else{
    if(Number(request.headers.get('content-length')??0)>limit)return Response.json({success:false,message:'Form is too large.'},{status:413,headers:noStore});
    try{body=await request.text();if(new TextEncoder().encode(body).byteLength>limit)return Response.json({success:false,message:'Form is too large.'},{status:413,headers:noStore});const value=JSON.parse(body);const master=['categories','generics','groups','manufacturers','units'].includes(path[1]);if(!(path[1]==='cash-register'?validRegisterBody(value,path[3]==='close'):path[1]==='purchase-returns'?(path[3]==='refunds'?validSupplierPayment(value):path[3]==='status'?validPurchaseStatusBody(value):validReturnBody(value)):path[1]==='purchases'?(path[3]==='payments'?validSupplierPayment(value):path[3]==='status'?validPurchaseStatusBody(value):validPurchaseBody(value)):path[1]==='suppliers'?validSupplierBody(value,request.method):master?validMasterBody(value,request.method):bulk?validBulkProxyBody(value,path[2]):path[1]==='stocks'?validStockProxyBody(value,path[2]):validMedicineProxyBody(value,request.method)))throw new Error('Invalid fields');}
    catch{return Response.json({success:false,message:'Invalid form fields.'},{status:422,headers:noStore});}
    headers['Content-Type']='application/json';headers['Idempotency-Key']=key;
    }
    }
  }
  try{
    const upstream=await fetch(target.url+new URL(request.url).search,{
      method:request.method,headers,body,
      cache:'no-store',redirect:'error',signal:AbortSignal.any([request.signal,AbortSignal.timeout(15000)]),
    });
    if(((path[0]==='workspace'&&path[1]==='entitlement-ticket')||(path[0]==='auth'&&path[1]==='socket-ticket'))&&upstream.ok){
      const response=await upstream.json();
      const socket=new URL(process.env.BACKEND_SOCKET_URL||new URL(target.url).origin);
      if(typeof response?.data?.ticket!=='string'||response.data.namespace!=='/tenant'||
        !['https:','http:'].includes(socket.protocol)||socket.username||socket.password)throw new Error('Invalid workspace socket ticket');
      return Response.json({success:true,data:{ticket:response.data.ticket,socketUrl:socket.origin}},
        {headers:noStore});
    }
    if(mediaContent&&upstream.ok){const safe=privateMediaHeaders(upstream.headers);if(!safe){await upstream.body?.cancel();return Response.json({success:false,message:'Private file could not be verified.'},{status:502,headers:noStore});}return new Response(upstream.body,{status:upstream.status,headers:safe});}
    if(requestProofDownload&&upstream.ok)return await privateRequestProofResponse(upstream)??Response.json({success:false,message:'Private proof could not be verified.'},{status:502,headers:noStore});
    return new Response(upstream.body,{status:upstream.status,headers:{...noStore,'Content-Type':upstream.headers.get('content-type')??'application/json'}});
  }catch{return Response.json({success:false,message:'Shop workspace could not be reached.'},{status:502,headers:noStore});}
}
export const GET=proxy;
export const POST=proxy;
export const PATCH=proxy;
export const DELETE=proxy;
