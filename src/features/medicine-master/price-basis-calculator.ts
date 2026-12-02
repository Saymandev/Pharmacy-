import type {PriceDraft} from './verification-contract';

/** Comparison only: never infer pack quantity from text or set shop price. */
export function calculatePackComparison(amount:string,basis:PriceDraft['priceBasis'],quantity:string):{unit:string;pack:string;unitRounded:boolean}|null{
  if(!/^\d{1,7}(?:\.\d{1,2})?$/.test(amount)||!/^\d{1,5}$/.test(quantity)||!['UNIT','PACK'].includes(basis))return null;
  const [whole,fraction='']=amount.split('.');
  const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  const count=Number(quantity);
  if(cents<=0||!Number.isSafeInteger(cents)||count<=0||count>10000)return null;
  const pack=basis==='UNIT'?cents*count:cents;
  if(pack>1000000000)return null;
  const unit=basis==='UNIT'?cents:Math.floor((cents*2+count)/(count*2));
  const unitRounded=basis==='PACK'&&cents%count!==0;
  return {unit:(unit/100).toFixed(2),pack:(pack/100).toFixed(2),unitRounded};
}
