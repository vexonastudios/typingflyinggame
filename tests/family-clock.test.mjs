import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { setImmediate as flush } from 'node:timers/promises';

const source = readFileSync('family-clock.js','utf8');
const key = 'a'.repeat(32);
const player = {key,name:'Alex',allowed:true,remainingSeconds:60};
function fixture({previous=key, status=player, grant=45, offline=false, busy=false}={}) {
  const calls=[], timers=[], events={}, root={style:{}}, redirects=[];
  const location = {pathname:'/connect4',origin:'https://games.bodeebooks.com',
    replace:path=>redirects.push(path),reload:()=>redirects.push('reload')};
  const listen = (name,cb)=>{events[name]=cb;};
  const storage = {getItem:()=>previous,setItem:(_,value)=>{previous=value;},removeItem:()=>{previous='';}};
  const document={readyState:'complete',documentElement:root,getElementById:()=>null,addEventListener:listen};
  vm.runInNewContext(source,{
    location,localStorage:storage,AbortSignal,window:{addEventListener:listen},
    document,
    setTimeout(fn,ms){const t={fn,ms};timers.push(t);return t;},
    clearTimeout(t){if(t)t.canceled=true;},
    async fetch(url,init) {
      assert.equal(url,'https://www.bodeebooks.com/api/family-game-profile/');
      assert.equal(init.credentials,'include');
      const body=JSON.parse(init.body);
      calls.push(body);
      if (offline) throw Error('offline');
      if (body.action==='player') return Response.json({player:status});
      if (busy) return new Response('',{status:409});
      return Response.json({id:'receipt',remainingSeconds:grant});
    },
  });
  return {calls,timers,events,root,redirects,document};
}

test('each browser game loads the family check before local timer and player selection',()=>{
  const pages=[...readdirSync('.').filter(name=>name.endsWith('.html')), 'godot-racer/index.html'];
  let count=0;
  for (const page of pages) {
    const html=readFileSync(page,'utf8');
    if (!html.includes('play-timer.js')) continue;
    const clock=html.indexOf('family-clock.js');
    assert.ok(clock>0 && clock<html.indexOf('play-timer.js'),page);
    if (html.includes('profile-manager.js')) assert.ok(clock<html.indexOf('profile-manager.js'),page);
    count++;
  }
  assert.ok(count>=24);
});
test('a managed game waits for its player, renews and finishes the same receipt',async()=>{
  const f=fixture();
  assert.ok(f.root.inert);
  await flush();
  assert.equal(f.root.inert,false);
  assert.deepEqual(f.calls,[{action:'player'},{action:'start',playerKey:key}]);
  await f.timers.find(t=>t.ms<=15000).fn();
  assert.deepEqual(f.calls.at(-1),{action:'renew',id:'receipt'});
  f.events.pagehide();
  assert.deepEqual(f.calls.at(-1),{action:'finish',id:'receipt'});
  assert.ok(f.root.inert);
});
test('no play after expiry, denied access, duplicate receipts, or loss of connection',async()=>{
  for (const [options,reason] of [[{offline:true},'offline'],[{status:{...player,allowed:false}},'ended'],[{busy:true},'busy']]) {
    const f=fixture(options);
    await flush();
    assert.deepEqual(f.redirects,['/?game='+reason]);
    assert.ok(f.root.inert);
  }
  const f=fixture({grant:1});
  await flush();
  assert.ok(f.timers[0].ms<=1000);
  f.timers[0].fn();
  assert.deepEqual(f.redirects,['/?game=ended']);
});
test('guests use local play, changing children reloads before any game starts',async()=>{
  const guest=fixture({previous:'',status:null});
  const sibling=fixture({status:{...player,key:'b'.repeat(32)}});
  await flush();
  assert.deepEqual(guest.calls,[{action:'player'}]);
  assert.equal(guest.root.inert,false);
  assert.deepEqual(sibling.calls,[{action:'player'}]);
  assert.deepEqual(sibling.redirects,['reload']);
});
test('a hidden tab stops spending minutes and rechecks its player on return',async()=>{
  const f=fixture();
  await flush();
  f.document.hidden=true;
  f.events.visibilitychange();
  assert.equal(f.calls.at(-1).action,'finish');
  assert.ok(f.root.inert);
  f.document.hidden=false;
  f.events.visibilitychange();
  await flush();
  assert.deepEqual(f.calls.slice(-2).map(c=>c.action),['player','start']);
});
