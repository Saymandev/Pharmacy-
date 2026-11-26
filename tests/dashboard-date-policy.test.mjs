import test from 'node:test';
import assert from 'node:assert/strict';
import {dashboardBuckets,dashboardPreset,shiftDate,validDashboardRange} from '../src/features/shops/dashboard-date-policy.ts';

const branch='11111111-1111-4111-8111-111111111111';

test('dashboard presets use Dhaka calendar dates, with inclusive today/week/month windows',()=>{
 assert.deepEqual(dashboardPreset('today','2026-11-26'),{startDate:'2026-11-26',endDate:'2026-11-26'});
 assert.deepEqual(dashboardPreset('week','2026-11-26'),{startDate:'2026-11-20',endDate:'2026-11-26'});
 assert.deepEqual(dashboardPreset('month','2026-11-26'),{startDate:'2026-10-28',endDate:'2026-11-26'});
 assert.equal(shiftDate('2024-03-01',-1),'2024-02-29');
});

test('dashboard date validation rejects future, reversed, invalid, unknown and overlong ranges',()=>{
 assert(validDashboardRange(branch,{startDate:'2026-11-01',endDate:'2026-11-26'},'2026-11-26'));
 for(const dates of [
  {startDate:'2026-11-26',endDate:'2026-11-27'},
  {startDate:'2026-11-25',endDate:'2026-11-24'},
  {startDate:'2026-02-30',endDate:'2026-11-26'},
  {startDate:'2025-01-01',endDate:'2026-11-26'},
 ])assert.equal(validDashboardRange(branch,dates,'2026-11-26'),false);
 assert.equal(validDashboardRange('foreign',{startDate:'2026-11-25',endDate:'2026-11-26'},'2026-11-26'),false);
});

test('dashboard chart always covers the exact selected range with at most seven bounded API requests',()=>{
 for(const days of [1,2,7,8,30,90,366]){
  const range={startDate:'2025-11-26',endDate:shiftDate('2025-11-26',days-1)};
  const buckets=dashboardBuckets(range);
  assert.equal(buckets.length,Math.min(days,7));
  assert.equal(buckets[0].startDate,range.startDate);
  assert.equal(buckets.at(-1).endDate,range.endDate);
  for(let i=1;i<buckets.length;i++)assert.equal(buckets[i].startDate,shiftDate(buckets[i-1].endDate,1));
  assert.equal(buckets.reduce((total,b)=>total+1+(Date.parse(b.endDate)-Date.parse(b.startDate))/86400000,0),days);
 }
 assert.throws(()=>dashboardBuckets({startDate:'2026-11-28',endDate:'2026-11-26'}));
});
