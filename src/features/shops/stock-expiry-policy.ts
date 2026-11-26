export type StockExpiryStatus='expired'|'soon'|'valid';

/** Expiry is a calendar date in the branch's Asia/Dhaka timezone, not an instant. */
export function stockExpiryStatus(expiryDate:string,now:Date=new Date(),warningDays=90):StockExpiryStatus{
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value=(type:'year'|'month'|'day')=>parts.find(part=>part.type===type)?.value??'';
 const today=`${value('year')}-${value('month')}-${value('day')}`;
 const expiry=expiryDate.slice(0,10);
 if(expiry<today)return 'expired';
 const warningEnd=new Date(Date.UTC(Number(value('year')),Number(value('month'))-1,Number(value('day'))+warningDays)).toISOString().slice(0,10);
 return expiry<=warningEnd?'soon':'valid';
}
