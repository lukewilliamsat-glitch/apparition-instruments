import assert from 'node:assert/strict';
import {outboundReportStatus} from './handler.mjs';
assert.equal(outboundReportStatus('Listing stock',{held:6,confirmed:3,reasons:{batch:6}}),200);
assert.equal(outboundReportStatus('Listing stock',{held:3,confirmed:3,reasons:{batch:3}}),200);
assert.equal(outboundReportStatus('Listing stock',{held:0,confirmed:0,reasons:{}}),200);
for(const [op,report] of [
 ['Listing stock',{held:6,confirmed:0,reasons:{batch:6}}],
 ['Listing stock',{held:6,confirmed:3,reasons:{batch:5,readback:1}}],
 ['Listing stock',{held:1,confirmed:1,reasons:{'ack-5':1}}],
 ['Dispatch',{held:6,confirmed:3,reasons:{batch:6}}]
])assert.equal(outboundReportStatus(op,report),409);
console.log('Confirmed batch progress schedules the next regular cycle; provider, readback and dispatch holds still back off.');
