import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, readdirSync } from 'node:fs';

function fixture(enabled) {
  const key = 'c'.repeat(32), calls = [], records = [];
  const window = { BodeeFamily: { connected: true, key } };
  vm.runInNewContext(readFileSync('family-records.js', 'utf8'), {
    window, AbortSignal, fetch: async (url, opts) => {
      assert.equal(opts.credentials,'include');
      calls.push(JSON.parse(opts.body));
      return Response.json({enabled,version:4,entries:[{item:'harvest',amount:6}]});
    }
  });
  window.FamilyRecords.receive((...args)=>records.push(args));
  return {key, calls, window, sync:window.FamilyRecords, records};
}

test('an unpaired, opted-out or switched player cannot upload a record',async()=>{
  const {key, calls, sync, records} = fixture(false);
  await sync.save('harvest',2);
  await sync.connect('a'.repeat(32));
  assert.equal(calls.length,0);
  await sync.connect(key);
  await sync.save('harvest',3);
  assert.equal(calls.length,1);
  assert.deepEqual(records,[]);
});

test('one read per game, then only the selected player’s newly earned record',async()=>{
  const {key,calls,window,sync,records} = fixture(true);
  await sync.connect(key);
  await sync.connect(key);
  assert.deepEqual(records,[['harvest',6]]);
  await sync.save('harvest',7);
  assert.deepEqual(calls[1],{action:'progress',area:'games',playerKey:key,operation:'save',version:4,item:'harvest',amount:7});
  window.BodeeFamily.key='b'.repeat(32);
  await sync.save('harvest',8);
  assert.equal(calls.length,2);
});

test('Fence Busters career and high score use the current profile',()=>{
  const window={}, keys=[];
  const source=readFileSync('baseball.js','utf8').replace('new FenceBusters();','window.Test = FenceBusters;');
  vm.runInNewContext(source,{ window, ProfileManager:{ getKey:k=>'alex.'+k },
    document:{getElementById:()=>({})},localStorage:{getItem:k=>{keys.push(k);return null;}} });
  const game=Object.assign(Object.create(window.Test.prototype), {event:'derby',difficulty:'legend',playerCount:1});
  game._updateBestRecord();
  assert.deepEqual(keys,['alex.fence-busters-v2-derby-legend-1','alex.fence-busters-career-v1']);
});

test('managed games never start visitor tracking before a player is selected',()=>{
  for (const file of readdirSync('.').filter(f=>f.endsWith('.html'))) {
    const html=readFileSync(file,'utf8');
    if (html.includes('family-clock.js')) assert.doesNotMatch(html,/googletagmanager|bodee-analytics/,file);
  }
});

test('fastest times decrease while top scores increase, and stopped players cannot save',async()=>{
  const {key,calls,window,sync}=fixture(true);
  await sync.connect(key);
  for(const v of [6,10,3,0,NaN]) await sync.best('chess',v);
  for(const v of [80,80,75,120]) await sync.best('math-ascent',v);
  window.BodeeFamily.key='d'.repeat(32);
  await sync.best('math-ascent',500);
  assert.deepEqual(calls.slice(1).map(c=>c.amount),[6,3,80,120]);
});

test('every score-capable game loads the progress client and emits its own record',()=>{
  const scripts={'duel':'duel.js','spelling':'spelling.js','chess':'chess.js','pool':'pool.js','connect4':'connect4.js','sky-typer':'game.js','tower':'tower.js','foosball':'foosball.js','tank':'tank-main.js','math-race':'math-race.js','math-ascent':'math-ascent.js','nerf':'nerf.js','bug-match':'bug-match.js','castle':'castle.js','broadside':'broadside-game/game.mjs','racer':'racer.js','ramp':'ramp.js','bridge':'bridge.js','david':'david.js','nerf-campaign':'nc-main.js'};
  for (const [name,script] of Object.entries(scripts)) {
    const html=readFileSync(name+'.html','utf8');
    assert.ok(html.includes('family-records.js') && html.indexOf('family-records.js')<html.indexOf(script),name);
    assert.ok(readFileSync(script,'utf8').includes("FamilyRecords?.best('"+name+"'"),name);
  }
});
