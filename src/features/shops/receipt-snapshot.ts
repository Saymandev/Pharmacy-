export type ReceiptSnapshot={schemaVersion:1;tenantId:string;branchId:string;name:string;branchName:string;address:string;phone:string;footer:string;brandingRevision:number;template:'standard'|'compact';templateVersion:number;logo?:{id:string}|null;issuedBy?:{userId:string;username:string;name:string}};
export function receiptSnapshot(value:unknown,tenantId:string,branchId:string):ReceiptSnapshot|null{
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const v=value as ReceiptSnapshot;
 if(v.schemaVersion!==1||v.tenantId!==tenantId||v.branchId!==branchId||!['standard','compact'].includes(v.template)||!Number.isInteger(v.templateVersion)||v.templateVersion<1||!Number.isInteger(v.brandingRevision)||v.brandingRevision<0)return null;
 for(const [key,max] of [['name',150],['branchName',200],['address',500],['phone',40],['footer',500]] as const)if(typeof v[key]!=='string'||v[key].length>max)return null;
 if(v.issuedBy!==undefined){
  const issuer=v.issuedBy;
  if(!issuer||typeof issuer!=='object'||typeof issuer.userId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/.test(issuer.userId)||typeof issuer.username!=='string'||!issuer.username.trim()||issuer.username.length>100||typeof issuer.name!=='string'||!issuer.name.trim()||issuer.name.length>150)return null;
 }
 return v;
}
