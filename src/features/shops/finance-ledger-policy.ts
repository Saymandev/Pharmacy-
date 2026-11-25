const isRecord=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const optionalId=(value:unknown)=>value==null||uuid(value);
export const financeTransactionTypes=['opening','sale','purchase','sale-return','purchase-return','customer-advance','expense','income','expense-reversal','income-reversal','transfer','withdraw','adjustment'] as const;
export type FinanceTransaction={
 id:string;tenantId:string;branchId:string;txnId:string;flowType:'in'|'out';txnType:typeof financeTransactionTypes[number];
 amount:string|number;paymentMethod:string|null;note:string|null;createdAt:string;accountId:string;
 account:{id:string;name:string;type:string};transferId:string|null;saleId:string|null;purchaseId:string|null;
 saleReturnId:string|null;purchaseReturnId:string|null;customerId:string|null;expenseId:string|null;incomeId:string|null;
 cashRegisterSessionId:string|null;
};
export function validFinanceTransaction(value:unknown,tenantId:string,branchId:string):value is FinanceTransaction{
 if(!isRecord(value)||!uuid(value.id)||value.tenantId!==tenantId||value.branchId!==branchId||!uuid(value.accountId)
  ||typeof value.txnId!=='string'||!value.txnId.trim()||!['in','out'].includes(String(value.flowType))
  ||!financeTransactionTypes.some(t=>t===value.txnType)||!['string','number'].includes(typeof value.amount)
  ||!String(value.amount).trim()||!Number.isFinite(Number(value.amount))||Number(value.amount)<=0||Number(value.amount)>99999999.99
  ||!Number.isInteger(Math.round(Number(value.amount)*100))||Math.abs(Number(value.amount)*100-Math.round(Number(value.amount)*100))>0.001
  ||typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt))
  ||!(value.paymentMethod===null||typeof value.paymentMethod==='string')||!(value.note===null||typeof value.note==='string')
  ||!isRecord(value.account)||value.account.id!==value.accountId||!value.account.name||typeof value.account.name!=='string'||typeof value.account.type!=='string')return false;
 return ['transferId','saleId','purchaseId','saleReturnId','purchaseReturnId','customerId','expenseId','incomeId','cashRegisterSessionId'].every(key=>optionalId(value[key]));
}
