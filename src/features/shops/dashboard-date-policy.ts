import {reportWindow} from './report-policy.ts';

export type DashboardRange={startDate:string;endDate:string};
export type DashboardPreset='today'|'week'|'month';
export type DashboardBucket=DashboardRange;

export const dhakaDate=(date:Date)=>new Date(date.getTime()+21600000).toISOString().slice(0,10);
export const shiftDate=(iso:string,days:number)=>new Date(Date.parse(`${iso}T00:00:00Z`)+days*86400000).toISOString().slice(0,10);

export function dashboardPreset(preset:DashboardPreset,today=dhakaDate(new Date())):DashboardRange{
 return {startDate:shiftDate(today,preset==='today'?0:preset==='week'?-6:-29),endDate:today};
}

export function validDashboardRange(branchId:string,range:DashboardRange,today=dhakaDate(new Date())){
 return reportWindow({branchId,startDate:range.startDate,endDate:range.endDate,search:''},today);
}

/** At most seven non-overlapping report buckets, even for a 366-day range. */
export function dashboardBuckets(range:DashboardRange):DashboardBucket[]{
 const days=Math.round((Date.parse(`${range.endDate}T00:00:00Z`)-Date.parse(`${range.startDate}T00:00:00Z`))/86400000)+1;
 if(!Number.isSafeInteger(days)||days<1||days>366)throw new Error('Invalid dashboard date range.');
 const columns=Math.min(7,days);
 return Array.from({length:columns},(_,index)=>({
  startDate:shiftDate(range.startDate,Math.floor(index*days/columns)),
  endDate:shiftDate(range.startDate,Math.floor((index+1)*days/columns)-1),
 }));
}
