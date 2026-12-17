import assert from 'node:assert/strict';
import test from 'node:test';
import {sitmFixture} from './sitm-repair-fixture.js';
import {sitmRepair,sitmRepairRanges,validateSitmReplacement} from '../src/monitor-sitm-repair.js';

test('SITM replacement reuses the retained tail and preserves the actual listing boundary',()=>{
 const evidence=sitmFixture();
 assert.deepEqual(sitmRepairRanges(),[{from:'2019-11-21',to:'2024-11-18'},{from:'2024-11-19',to:'2026-11-16'}]);
 const revised=validateSitmReplacement(evidence);
 assert.deepEqual(revised.rows,evidence.bars);
 assert.equal(revised.rows[0][0],sitmRepair.listing);
 assert.equal(evidence.original.rows[0][0],'2019-11-20');
});
test('SITM rejects bad OHLC, session coverage, volume, price factor, split continuity and quote basis',()=>{
 const mutations=[
  [e=>{e.responses[0][2].high=0;},/calendar_or_ohlcv/],
  [e=>{e.responses[0].splice(1,1);},/calendar_or_ohlcv/],
  [e=>{e.responses[0][1].symbol='OTHER';},/repair_scope/],
  [e=>{e.responses[0][1].volume++;},/volume_factor/],
  [e=>{e.responses[0][1].close+=0.2;},/price_factor/],
  [e=>{const p=e.original.pending.rows.find(r=>r[0]===sitmRepair.firstAdjustedSession);for(let i=1;i<=4;i++)p[i]*=3;},/split_continuity/],
  [e=>{e.quote.previousClose*=3;},/quote_basis/],
 ];
 for(const [mutate,error] of mutations){
  const evidence=sitmFixture();mutate(evidence);
  assert.throws(()=>validateSitmReplacement(evidence),error);
 }
});
