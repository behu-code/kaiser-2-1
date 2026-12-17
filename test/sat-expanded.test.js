import test from 'node:test';
import assert from 'node:assert/strict';
import {bank,MOCKS,correct,route,scale} from '../sat-bank.js';
test('All 20 forms retain 98 questions on either route, with valid keys',()=>{
 assert.equal(MOCKS.length,20);
 assert.equal(new Set(MOCKS.map(x=>x.id)).size,20);
 let expandedPrompts=new Set();
 for (const m of MOCKS){
  const b=bank(m.id), all=new Set();
  assert.deepEqual(b,bank(m.id));
  for(const [key,qs] of Object.entries(b)){
   assert.equal(qs.length,key.startsWith('rw')?27:22);
   for(const q of qs){
    assert.ok(q.prompt && q.topic && q.explanation);
    assert.equal(correct(q,q.answer),true);
    assert.equal(correct(q,''),false);
    if(q.options){assert.equal(new Set(q.options).size,4);assert.ok(q.options.includes(q.answer))}
    if(Number(m.id.slice(4))>=4){assert.ok(!all.has(q.prompt),'Repeated question in '+m.id);all.add(q.prompt);expandedPrompts.add(q.prompt)}
   }
  }
 }
 assert.ok(expandedPrompts.size>=2300);
});
test('Routing and score limits remain unchanged',()=>{
 assert.equal(route(19,27),'Hard');assert.equal(route(18,27),'Easy');
 assert.equal(route(16,22),'Hard');assert.equal(route(15,22),'Easy');
 assert.equal(scale(27,27,27,'Hard'),800);
 assert.equal(scale(27,27,27,'Easy'),660);
 assert.equal(scale(0,0,22,'Easy'),200);
});
