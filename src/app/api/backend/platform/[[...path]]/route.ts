import {validEntitlementBody} from "@/features/platform/entitlement-policy";
import {validBillingReview,validBillingPlanApproval} from '@/features/shops/billing-portal-policy';
import {privateRequestProofResponse} from '@/lib/server/billing-request-proof-proxy';
import { cookies } from "next/headers";
import { platformTarget } from "@/lib/server/platform-policy";
import {isBulkPriceCommand,platformCommandByteLimit,readBoundedCommand} from "@/lib/server/platform-command-body";
import { isSameOriginRequest } from "@/lib/server/request-security";
import {
  validPlatformCommand,
  validOperatorStatusCommand,
  validOperatorCapabilitiesCommand,
  validOperatorCreateCommand,
  validSupportCommand,
  validNotificationCommand,
  validShopIntake,
  validShopNameCommand,
  validShopContactCommand,
} from "@/features/platform/platform-policy";
import { validIssueOwnerInvite, validRevokeOwnerInvite } from "@/features/platform/owner-invitation-policy";
import { validCommercialBody } from "@/features/platform/commercial-policy";
import { validBillingBody } from "@/features/platform/billing-policy";
import { validActivationCommand } from "@/features/platform/activation-policy";
import { validCatalogCommand } from "@/features/platform/customization-catalog-policy";
import {validOwnerTransferExecutionCommand,validOwnerChangeProposal,validOwnerChangeDecisionCommand} from '@/features/platform/platform-policy';
import {validMasterDecision} from '@/features/medicine-master/contract';
import {validClinicalTriage,validClinicalSourceRequest} from '@/features/medicine-master/clinical-contract';
import {validPriceDecision,validPriceDraft,validBulkPriceRequest} from '@/features/medicine-master/verification-contract';
function validLocalizationReview(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as Record<string,unknown>,names=v.localizedNames;
 return Object.keys(v).length===5&&typeof v.recordKey==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v.recordKey)&&typeof v.contentHash==='string'&&/^[a-f0-9]{64}$/.test(v.contentHash)&&typeof v.reason==='string'&&v.reason.trim().length>=10&&v.reason.length<=1000&&v.confirmed===true&&!!names&&typeof names==='object'&&!Array.isArray(names)&&Object.keys(names).length>0&&Object.entries(names).every(([k,s])=>k==='aliases'?Array.isArray(s)&&s.length>=1&&s.length<=20&&s.every(a=>typeof a==='string'&&a.trim().length>=2&&a.trim().length<=80&&/^[a-zA-Z][a-zA-Z .'-]*$/.test(a.trim())):['brandName','genericName','manufacturer','strength','dosageForm'].includes(k)&&typeof s==='string'&&s.trim().length>0&&s.length<=300&&/[\u0980-\u09ff]/.test(s));
}
function validLocalizationBatch(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const v=value as {rows?:unknown[]};
 return Object.keys(v).length===1&&Array.isArray(v.rows)&&v.rows.length>=1&&v.rows.length<=10&&v.rows.every(validLocalizationReview)&&new Set(v.rows.map(row=>(row as {recordKey:string}).recordKey)).size===v.rows.length;
}
function validOperatorInvitation(path:string[],value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 if(path.length===3)return Object.keys(value).length===0;
 const entry=value as Record<string,unknown>;
 const envelope=typeof entry.id==='string'&&/^[0-9a-f-]{36}$/i.test(entry.id)&&typeof entry.email==='string'&&entry.email.length<=254&&
  entry.email.includes('@')&&typeof entry.reason==='string'&&entry.reason.trim().length>=5&&entry.reason.length<=1000;
 if(Object.keys(entry).length===5)return envelope&&typeof entry.roleId==='string'&&/^[0-9a-f-]{36}$/i.test(entry.roleId)&&
  Number.isInteger(entry.roleRevision)&&Number(entry.roleRevision)>0;
 return Object.keys(entry).length===4&&typeof entry.id==='string'&&/^[0-9a-f-]{36}$/i.test(entry.id)&&
  typeof entry.email==='string'&&entry.email.length<=254&&entry.email.includes('@')&&
  validOperatorCreateCommand({username:'invited-user',capabilities:entry.capabilities,reason:entry.reason});
}
function validPlatformRole(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const body=value as Record<string,unknown>;
 const role=typeof body.roleId==='string'&&/^[0-9a-f-]{36}$/i.test(body.roleId);
 const validRevision=Number.isInteger(body.revision)&&Number(body.revision)>0;
 const reason=typeof body.reason==='string'&&body.reason.trim().length>=5&&body.reason.length<=1000;
 const target=typeof body.operatorId==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(body.operatorId)&&
  typeof body.expectedUpdatedAt==='string'&&Number.isFinite(Date.parse(body.expectedUpdatedAt));
 if(!reason)return false;
 const size=Object.keys(body).length;
 if(body.action==='remove')return size===4&&target;
 if(body.action==='assign')return size===6&&target&&role&&validRevision;
 if(body.action==='retire')return size===4&&role&&validRevision;
 return role&&(body.action==='create'&&size===5||body.action==='edit'&&size===6&&validRevision)&&typeof body.name==='string'&&
  body.name.trim().length>=1&&body.name.length<=100&&validOperatorCreateCommand({username:'role',capabilities:body.capabilities,reason:body.reason});
}
function validAnnouncementCommand(action:string,value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const body=value as Record<string,unknown>;
 const send=action==='announcements';
 return Object.keys(body).length===(send?5:4)&&
  Array.isArray(body.shopIds)&&body.shopIds.every(id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(id))&&
  (body.audience==='ALL'&&body.shopIds.length===0||body.audience==='SELECTED'&&body.shopIds.length>0)&&
  typeof body.subject==='string'&&body.subject.trim().length>0&&body.subject.length<=150&&
  typeof body.message==='string'&&body.message.trim().length>0&&body.message.length<=4000&&
  (!send||typeof body.fingerprint==='string'&&/^[a-f0-9]{64}$/.test(body.fingerprint));
}
const validProvision = (value: unknown) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === 1 &&
  "reason" in value &&
  typeof value.reason === "string" &&
  value.reason.trim().length >= 5 &&
  value.reason.trim().length <= 1000;
type Context = { params: Promise<{ path?: string[] }> };
const noStore = { "Cache-Control": "no-store" };
async function readProof(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1048576) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  if (!size) return null;
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result.buffer;
}
async function proxy(request: Request, context: Context) {
  const { path = [] } = await context.params,
    target = platformTarget(path, request.method),
    mutating = request.method !== "GET";
  if (!target)
    return Response.json(
      { success: false, message: "Platform preview unavailable" },
      { status: 404, headers: noStore },
    );
  if (mutating && !isSameOriginRequest(request))
    return Response.json(
      { success: false, message: "Request origin could not be verified." },
      { status: 403, headers: noStore },
    );
  const token = (await cookies()).get("pharmacy_access")?.value;
  if (!token)
    return Response.json(
      { success: false, message: "Sign in to continue." },
      { status: 401, headers: noStore },
    );
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  const requestProofDownload=path[2]==='billing-request-proofs';
  if((requestProofDownload||path[2]==='billing-requests'&&path[4]==='proofs')&&new URL(request.url).search)return Response.json({success:false,message:'Invalid proof query.'},{status:422,headers:noStore});
  let body: string | ArrayBuffer | undefined;
  const proof =
    path[2] === "billing" && path[3] === "payments" && path[5] === "proofs";
  if (mutating && proof) {
    const key = request.headers.get("idempotency-key"),
      mime = request.headers.get("content-type"),
      name = request.headers.get("x-proof-name"),
      reason = request.headers.get("x-billing-reason");
    if (
      !key ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(key) ||
      new URL(request.url).search ||
      !mime ||
      !["application/pdf", "image/png", "image/jpeg"].includes(mime) ||
      !name ||
      name.length > 500 ||
      !reason ||
      reason.length > 4000
    )
      return Response.json(
        {
          success: false,
          message: "Check proof type, name, reason and save key.",
        },
        { status: 422, headers: noStore },
      );
    const proofBody = await readProof(request);
    if (!proofBody)
      return Response.json(
        { success: false, message: "Proof must be at most 1 MB." },
        { status: 422, headers: noStore },
      );
    body = proofBody;
    headers["Content-Type"] = mime;
    headers["Idempotency-Key"] = key;
    headers["X-Proof-Name"] = name;
    headers["X-Billing-Reason"] = reason;
  }
  if (mutating && !proof) {
    const key = request.headers.get("idempotency-key");
    if (
      !key ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(key) ||
      new URL(request.url).search ||
      request.headers.get("content-type")?.split(";")[0].trim() !==
        "application/json"
    )
      return Response.json(
        {
          success: false,
          message: "A JSON body and valid save key are required.",
        },
        { status: 422, headers: noStore },
      );
    try {
      const limit=platformCommandByteLimit(path);
      const command=await readBoundedCommand(request,limit);
      if(command===null)return Response.json({success:false,message:isBulkPriceCommand(path)?"Price evidence request exceeds 1 MiB. Split the CSV into smaller batches.":"Command payload exceeds its size limit."},{status:413,headers:noStore});
      body=command;
      const value = JSON.parse(body);
      if (
        !(path[0]==='medicine-master'?(path[1]==='research-uploads'?(path[2]==='approve-localization'&&validLocalizationReview(value)||path[2]==='approve-localization-batch'&&validLocalizationBatch(value)):path[1]==='verification'?(path.length===3&&path[2]==='bulk-prices'&&validBulkPriceRequest(value)||path.length===4&&path[3]==='registry-check'&&value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===0||path.length===4&&path[3]==='prices'&&validPriceDraft(value)||path.length===5&&path[2]==='prices'&&path[4]==='decision'&&validPriceDecision(value)):path[1]==='clinical-drafts'?(path[3]==='source-check'?validClinicalSourceRequest(value):validClinicalTriage(value)):validMasterDecision(value)):path[0]==='roles'?validPlatformRole(value):path[0]==='operator-invitations'?validOperatorInvitation(path,value):path[2]==='support-access'?validSupportCommand(path[3],value):path[0]==='operators'?(path.length===1?validOperatorCreateCommand(value):path[2]==='capabilities'?validOperatorCapabilitiesCommand(value):validOperatorStatusCommand(value)):path[0]==='operations'?(['announcement-preview','announcements'].includes(path[2])?validAnnouncementCommand(path[2],value):validNotificationCommand(value)):path[0]==='customization-catalog'||path[2]==='customization-catalog'?validCatalogCommand(path,request.method,value):path[2]==='owner-change-requests'?(path[4]==='execute'?validOwnerTransferExecutionCommand(value):path[4]==='decisions'?validOwnerChangeDecisionCommand(value):path.length===3?validOwnerChangeProposal(value):false):path[2]==='billing-requests'?(path[4]==='approve-plan'?validBillingPlanApproval(value):validBillingReview(value)):path[0] === "addons" || path[2] === "addons" ? validEntitlementBody(path,value) : path[2] === "billing"
          ? validBillingBody(path, value)
          : path[0] === "plans" || path[2] === "subscription"
            ? validCommercialBody(path, value)
            : path[2] === "activate"
              ? validActivationCommand(value)
              : path[2] === "provision"
                ? validProvision(value)
                : path[2] === "owner-invitations"
                  ? path.length === 5 ? validRevokeOwnerInvite(value) : validIssueOwnerInvite(value)
                  : path[2] === "profile-name"
                    ? validShopNameCommand(value)
                    : path[2] === "contact"
                    ? validShopContactCommand(value)
                    : request.method === "POST"
                    ? validShopIntake(value)
                    : validPlatformCommand(value))
      )
        throw new Error("Invalid command");
    } catch {
      return Response.json(
        { success: false, message: isBulkPriceCommand(path)? "Invalid price evidence CSV. Check medicine ID, price basis, source reference and source date.": "Check the shop details and reason." },
        { status: 422, headers: noStore },
      );
    }
    headers["Content-Type"] = "application/json";
    headers["Idempotency-Key"] = key;
  }
  try {
    const upstream = await fetch(target + new URL(request.url).search, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
    });
    if(requestProofDownload&&upstream.ok)return await privateRequestProofResponse(upstream)??Response.json({success:false,message:'Private proof could not be verified.'},{status:502,headers:noStore});
    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...noStore,
        "Content-Type":
          upstream.headers.get("content-type") ?? "application/json",
        ...(upstream.headers.get("content-disposition")
          ? {
              "Content-Disposition": upstream.headers.get(
                "content-disposition",
              )!,
              "X-Content-Type-Options": "nosniff",
            }
          : {}),
      },
    });
  } catch {
    return Response.json(
      { success: false, message: "Platform server is unavailable." },
      { status: 502, headers: noStore },
    );
  }
}
export const GET = proxy;
export const PATCH = proxy;
export const POST = proxy;
export const DELETE = proxy;
