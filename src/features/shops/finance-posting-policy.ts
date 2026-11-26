import {validSupplierPayment,type SupplierPayment} from './purchase-payment-policy.ts';

export type FinancePosting=SupplierPayment&{branchId:string;categoryId:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);

export function validFinancePosting(value:unknown):value is FinancePosting{
 if(!isRecord(value))return false;
 const {branchId,categoryId,...payment}=value;
 return typeof branchId==='string'&&uuid.test(branchId)&&typeof categoryId==='string'&&uuid.test(categoryId)&&validSupplierPayment(payment);
}

export function validFinancePostingResult(value:unknown,tenantId:string,kind:'income'|'expense',body:FinancePosting){
 if(!isRecord(value)||typeof value.id!=='string'||!uuid.test(value.id)||value.tenantId!==tenantId||value.status!=='posted'
  ||value.branchId!==body.branchId||value.accountId!==body.accountId||value.categoryId!==body.categoryId||Number(value.amount)!==body.amount
  ||!Array.isArray(value.transactions)||value.transactions.length!==1)return false;
 const tx:unknown=value.transactions[0];
 return isRecord(tx)&&tx.txnType===kind&&tx.flowType===(kind==='income'?'in':'out')&&tx.paymentMethod===body.paymentMethod&&Number(tx.amount)===body.amount;
}

export const financeAccountTypes=['cash','bank','mfs','asset','liability','equity','income','expense'] as const;
export type FinanceAccountProfile={name:string;type:string;description:string|null;isActive:boolean;openingBalance?:number};
export function validFinanceAccountProfile(value:unknown,creating:boolean):value is FinanceAccountProfile{
 if(!isRecord(value)||Object.keys(value).some(key=>!['name','type','description','isActive',...(creating?['openingBalance']:[])].includes(key)))return false;
 const amount=value.openingBalance;
 return typeof value.name==='string'&&value.name.trim().length>0&&value.name.length<=150
  &&financeAccountTypes.some(type=>type===value.type)&&typeof value.isActive==='boolean'
  &&(value.description===null||typeof value.description==='string'&&value.description.length<=2000)
  &&(!creating||typeof amount==='number'&&Number.isFinite(amount)&&amount>=0&&amount<=99999999.99&&/^\d+(\.\d{1,2})?$/.test(String(amount)));
}

export type FinanceMovementKind='transfer'|'withdraw';
export type FinanceTransfer={branchId:string;fromAccountId:string;toAccountId:string;amount:number;note:string};
export type FinanceWithdrawal=SupplierPayment&{branchId:string};
export type FinanceMovement=FinanceTransfer|FinanceWithdrawal;

type SourceAccount={id:string;type:string;isActive:boolean;currentBalance?:string|number|null};
/** The server still authoritatively checks the balance at posting time. */
export function financeMovementPreflight(source:SourceAccount|undefined,amountText:string,destination?:SourceAccount,methodAccountType?:string){
 if(!/^\d+(?:\.\d{1,2})?$/.test(amountText.trim())||Number(amountText)<=0||Number(amountText)>99999999.99)return 'Enter a positive amount with at most two decimal places.';
 if(!source?.isActive)return 'Choose an active source account.';
 if(methodAccountType&&source.type!==methodAccountType)return 'Choose a source account matching the payment method.';
 if(destination&&(!destination.isActive||destination.id===source.id))return 'Choose a different active destination account.';
 if(source.currentBalance!=null){
  const balance=Number(source.currentBalance);
  if(!Number.isFinite(balance)||!Number.isSafeInteger(Math.round(balance*100)))return 'Source account balance is unavailable. Refresh accounts before continuing.';
  if(Math.round(Number(amountText)*100)>Math.round(balance*100))return 'Amount exceeds the available source balance.';
 }
 return '';
}

export function financeFilterDateError(start:string,end:string){
 const valid=(value:string)=>!value||/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
 if(!valid(start)||!valid(end))return 'Enter valid filter dates.';
 if(start&&end&&start>end)return 'Start date must be on or before end date';
 return '';
}

export function validFinanceMovement(value:unknown,kind:FinanceMovementKind):value is FinanceMovement{
 if(!isRecord(value))return false;
 const {branchId,...rest}=value;
 if(typeof branchId!=='string'||!uuid.test(branchId)||typeof rest.note!=='string'||!rest.note.trim())return false;
 if(kind==='withdraw')return validSupplierPayment(rest);
 const {fromAccountId,toAccountId,...payment}=rest;
 return typeof fromAccountId==='string'&&typeof toAccountId==='string'&&uuid.test(fromAccountId)&&uuid.test(toAccountId)
  &&fromAccountId!==toAccountId&&Object.keys(payment).every(key=>key==='note'||key==='amount')
  &&validSupplierPayment({...payment,accountId:fromAccountId,paymentMethod:'cash'});
}

export function validFinanceMovementResult(value:unknown,tenantId:string,body:FinanceMovement){
 function matches(row:unknown,accountId:string,flow:'in'|'out',kind:FinanceMovementKind){
  return isRecord(row)&&typeof row.id==='string'&&uuid.test(row.id)&&row.tenantId===tenantId&&row.branchId===body.branchId
   &&row.accountId===accountId&&row.flowType===flow&&row.txnType===kind&&Number(row.amount)===body.amount;
 }
 if('accountId'in body)return matches(value,body.accountId,'out','withdraw')&&isRecord(value)&&value.paymentMethod===body.paymentMethod;
 if(!isRecord(value)||typeof value.transferId!=='string'||!uuid.test(value.transferId))return false;
 const {transferOut,transferIn}=value;
 return isRecord(transferOut)&&isRecord(transferIn)&&transferOut.id!==transferIn.id&&transferOut.transferId===value.transferId&&transferIn.transferId===value.transferId
  &&matches(transferOut,body.fromAccountId,'out','transfer')&&matches(transferIn,body.toAccountId,'in','transfer');
}
