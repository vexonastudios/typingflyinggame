import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { setImmediate as flush } from 'node:timers/promises';

const source = readFileSync('family-clock.js','utf8');
const key = 'a'.repeat(32);
const player = {key,name:'Alex',allowed:true,remainingSeconds:60};
function fixture({hub=false,previous=key, status=player, grant=45, offline=false, busy=false, revoked=false, disconnected=false, issue, wait, demoEligible=false, demoRunning=false, demoBusy=false, replies=[]}={}) {
  const calls=[], timers=[], events={}, root={style:{}}, redirects=[];
  const elements={
    offers:Array.from({length:3},()=>({hidden:true,classList:{toggle(){}}})),
    buttons:Array.from({length:3},()=>({hidden:true})),
  };
  const location = {pathname:hub?'/':'/connect4',origin:'https://games.bodeebooks.com',
    replace:path=>redirects.push(path),reload:()=>redirects.push('reload')};
  const listen = (name,cb)=>{events[name]=cb;};
  const storage = {getItem:()=>previous,setItem:(_,value)=>{previous=value;},removeItem:()=>{previous='';}};
  const document={readyState:'complete',documentElement:root,querySelectorAll:s=>s==='.demo-offer'?elements.offers:s==='.demo-retry'?elements.buttons:[],getElementById:id=>hub?(elements[id]??={remove(){}}):null,addEventListener:listen};
  vm.runInNewContext(source,{
    location,localStorage:storage,AbortSignal,URLSearchParams,window:{addEventListener:listen,cookieStore:{addEventListener:listen},setInterval(fn){events.poll=fn;}},
    document,
    setTimeout(fn,ms){const t={fn,ms};timers.push(t);return t;},
    clearTimeout(t){if(t)t.canceled=true;},
    async fetch(url,init) {
      assert.equal(url,'https://www.bodeebooks.com/api/family-game-profile/');
      assert.equal(init.credentials,'include');
      if (init.method==='GET') {
        calls.push({action:'refresh'});
        return new Response(null,{status:204});
      }
      const body=JSON.parse(init.body);
      calls.push(body);
      if (wait) await wait(body.action);
      if (offline) throw Error('offline');
      if (issue) return Response.json({code:issue},{status:403});
      if (revoked) return new Response(null,{status:401});
      if (body.action==='player') return Response.json(replies.shift() ?? {player:status,disconnected,demoEligible,demoRunning,demoBusy});
      if (busy) return new Response('',{status:409});
      return Response.json({id:'receipt',remainingSeconds:grant});
    },
  });
  return {calls,timers,events,root,redirects,document,elements,marker:()=>previous};
}

test('offers are visible only on eligible, verified guest visits and reflect a running trial',async()=>{
  const guest={hub:true,previous:'',status:null,demoEligible:true};
  for (const extra of [{},{demoRunning:true},{demoEligible:false},{offline:true},{issue:'different_family'},{previous:key,status:player}]) {
    const view=fixture({...guest,...extra});
    await flush();
    for(const offer of view.elements.offers){
      const hidden=extra.demoEligible===false || !!(extra.offline || extra.issue || extra.status);
      assert.equal(offer.hidden,hidden);
      if(!hidden)assert.match(offer.textContent,extra.demoRunning?/Continue/:/across all three/);
    }
  }
});
const busyGuest={hub:true,previous:'',status:null,demoBusy:true};
function pending(f){
  return f.timers.filter(t=>!t.canceled);
}
test('three busy cards share one staggered lookup and recover without launching or spending time',async()=>{
  const f=fixture({...busyGuest,replies:[{player:null,demoBusy:true},{player:null,demoEligible:true}]});
  await flush();
  assert.ok(f.elements.offers.every(o=>!o.hidden && /automatically/.test(o.textContent)));
  assert.ok(f.elements.buttons.every(b=>b.hidden));
  assert.equal(pending(f).length,1);
  const [retry]=pending(f);
  assert.ok(retry.ms>=15000 && retry.ms<25000);
  retry.fn();await flush();
  assert.equal(pending(f).length,0);
  assert.ok(f.elements.offers.every(o=>!o.hidden && /free 5-minute/.test(o.textContent)));
  assert.deepEqual(f.calls,[{action:'player'},{action:'player'}]);
});
test('sustained congestion backs off and stops until a guest requests another check',async()=>{
  const f=fixture(busyGuest);
  await flush();
  for(const base of [15000,30000,60000]){
    assert.equal(pending(f).length,1);
    const [t]=pending(f);
    assert.ok(t.ms>=base && t.ms<base+10000);
    t.fn();await flush();
  }
  assert.equal(pending(f).length,0);
  assert.ok(f.elements.buttons.every(b=>!b.hidden));
  assert.ok(f.elements.offers.every(o=>/still busy/.test(o.textContent)));
  f.elements.buttons[1].onclick();
  f.elements.buttons[2].onclick();
  await flush();
  assert.equal(f.calls.length,5);
  assert.ok(f.calls.every(c=>c.action==='player'));
  assert.equal(pending(f).length,1);
  assert.ok(f.elements.buttons.every(b=>b.hidden));
});
test('hidden and closed hubs cancel retries and eligibility is always rechecked on return',async()=>{
  const f=fixture(busyGuest);
  await flush();
  f.document.hidden=true;
  f.events.visibilitychange();
  assert.equal(pending(f).length,0);
  f.document.hidden=false;
  f.events.visibilitychange();await flush();
  assert.equal(f.calls.length,2);
  assert.equal(pending(f).length,1);
  f.events.pagehide();
  assert.equal(pending(f).length,0);
});
test('busy never overrides family restrictions, spent trials or non-Hub play',async()=>{
  for(const input of [{previous:key,status:player},{previous:'reconnect',revoked:true},{offline:true},{hub:false}]){
    const f=fixture({...busyGuest,...input});await flush();
    assert.ok(f.elements.offers.every(o=>o.hidden));
    assert.ok(!pending(f).some(t=>t.ms<25000));
  }
  const f=fixture({...busyGuest,replies:[{player:null,demoBusy:true},{player:null}]});
  await flush();pending(f)[0].fn();await flush();
  assert.equal(pending(f).length,0);
  assert.ok(f.elements.offers.every(o=>o.hidden));
});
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
test('a different household cannot start play, see a name or fall back to guest mode',async()=>{
  const issue='different_family';
  const game=fixture({issue});
  const home=fixture({hub:true,previous:'reconnect',issue});
  await flush();
  assert.deepEqual(game.calls,[{action:'player'}]);
  assert.deepEqual(game.redirects,['/?game=reconnect']);
  assert.ok(game.root.inert);
  assert.equal(game.marker(),'reconnect');
  assert.equal(home.elements.welcomeName.textContent,'Player');
  assert.match(home.elements.familyTitle.textContent,/another family/);
  assert.match(home.elements.familyLink.textContent,/Review connection/);
  assert.ok(home.elements.familyResults.hidden);
});

test('an unconfirmed parent pauses the game after a single refresh attempt',async()=>{
  const f=fixture({issue:'check_parent'});
  await flush();
  assert.deepEqual(f.calls.map(c=>c.action),['player','refresh','player']);
  assert.ok(f.root.inert);
  assert.equal(f.marker(),'reconnect');
});

test('a managed game waits for its player, renews and finishes the same receipt',async()=>{
  const f=fixture();
  assert.ok(f.root.inert);
  await flush();
  assert.equal(f.root.inert,false);
  assert.deepEqual(f.calls,[{action:'player'},{action:'start',playerKey:key,title:'connect4'}]);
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

test('a background hub shows exact balances without spending time or trusting the notice',async()=>{
  const status={...player,remainingSeconds:86};
  const f=fixture({hub:true,status});
  await flush();
  const title=()=>f.elements.familyTitle.textContent;
  assert.equal(title(),'Alex · 1m 26s left today');
  f.document.hidden=true;
  f.events.visibilitychange();
  f.document.cookie='other=1';
  f.events.change();
  assert.equal(f.calls.length,1);
  for(const [seconds,label] of [[59,'59s'],[65,'1m 05s'],[0,'0 min'],[120,'2 min']]){
    status.remainingSeconds=seconds;
    status.allowed=seconds>0;
    f.document.cookie='other=1; __Secure-bb-game-update=untrusted-'+seconds;
    if(seconds!==0) f.events.change();
    f.events.poll();
    await flush();
    assert.equal(title(),'Alex · '+label+' left today');
  }
  assert.deepEqual(f.calls.map(c=>c.action),Array(5).fill('player'));
  const guest=fixture({hub:true,previous:'',status:null});
  await flush();
  assert.equal(guest.timers.length,0);
});

test('revocation unloads the selected player, while a lost connection keeps the clock locked',async()=>{
  const hub=fixture({hub:true,revoked:true});
  const game=fixture({revoked:true});
  const offline=fixture({hub:true,offline:true});
  await flush();
  assert.deepEqual(hub.redirects,['reload']);
  assert.deepEqual(game.redirects,['/?game=reconnect']);
  assert.equal(hub.marker(),'reconnect');
  assert.deepEqual(offline.redirects,[]);
  assert.equal(offline.elements.familyTitle.textContent,'Game time unavailable');
});

test('a missing cookie never turns a managed browser into a guest, even on a direct game link',async()=>{
  const expired=fixture({status:null});
  const repeat=fixture({previous:'reconnect',status:null});
  const hub=fixture({previous:'reconnect',status:null,hub:true});
  const firstLoad=fixture({previous:'',offline:true});
  const released=fixture({previous:'reconnect',status:null,disconnected:true});
  const visitor=fixture({previous:'',status:null});
  await flush();
  for (const f of [expired,repeat]) {
    assert.equal(f.root.inert,true);
    assert.equal(f.marker(),'reconnect');
    assert.deepEqual(f.redirects,['/?game=reconnect']);
    assert.deepEqual(f.calls,[{action:'player'}]);
  }
  assert.deepEqual(hub.redirects,[]);
  assert.match(hub.elements.familyTitle.textContent,/reconnect/);
  assert.deepEqual(firstLoad.redirects,['/?game=offline']);
  assert.equal(released.marker(),'');
  assert.deepEqual(released.redirects,['reload']);
  assert.equal(visitor.root.inert,false);
});

for (const delay of ['finish','start','renew']) {
  test('switching away during '+delay+' releases old time before reopening', async () => {
    let resume;
    const gate = new Promise(resolve => { resume=resolve; });
    const f=fixture({wait: action => action===delay ? gate : undefined});
    await flush();
    if (delay === 'renew') {
      void f.timers.find(t=>t.ms===15000).fn();
      await flush();
    }
    f.document.hidden=true;
    f.events.visibilitychange();
    f.document.hidden=false;
    f.events.visibilitychange();
    await flush();
    if (delay!=='renew') {
      assert.equal(f.root.inert,true);
      assert.equal(f.calls.filter(c=>c.action==='start').length,1);
    }
    resume();
    await flush();
    assert.equal(f.calls.filter(c=>c.action==='finish').length,1);
    assert.equal(f.calls.filter(c=>c.action==='start').length,2);
    assert.equal(f.root.inert,false);
    assert.deepEqual(f.redirects,[]);
    assert.equal(f.timers.filter(t=>!t.canceled&&t.ms===15000).length,1);
  });
}
