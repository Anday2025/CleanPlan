import test from 'node:test';
import assert from 'node:assert/strict';
import {appFunction} from '../support/app-function.mjs';
const floor=appFunction('js/resident.js','getFloorDisplayName',{t:(key,args)=>args?`Etasje ${args.floor}`:key});
test('actual JS: floor name, fallback zero, and missing floor',()=>{
 assert.equal(floor({name:'H002',floor_number:2}),'H002');
 assert.equal(floor({floor_number:0}),'Etasje 0');
 assert.equal(floor({}),'notRegistered');assert.equal(floor(null),'notRegistered');
});
const complete=appFunction('js/resident.js','isAssignmentCompleted');
test('actual JS: signed or completed assignments are locked',()=>{
 for(const value of [{signed_by:'user'},{signed_at:'2026-10-10'},{status:'completed'}])assert.equal(complete(value),true);
 assert.equal(complete({status:'pending'}),false);assert.equal(complete(null),false);
});
const iso=appFunction('js/resident.js','dateToIso');
const add=appFunction('js/resident.js','addDays');
test('actual JS: local calendar dates and month rollover',()=>{
 const start=new Date(2026,0,31);assert.equal(iso(start),'2026-01-31');
 assert.equal(iso(add(start,1)),'2026-02-01');assert.equal(iso(start),'2026-01-31');assert.equal(iso(null),null);
});
