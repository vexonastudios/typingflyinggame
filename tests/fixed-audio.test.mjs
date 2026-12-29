import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, statSync} from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
const read = file => readFileSync(new URL('../' + file,import.meta.url), 'utf8');
const seen = new Set();
function clip(key) {
  const size = statSync(new URL('../sounds/v1/' + key + '.mp3', import.meta.url)).size;
  assert.ok(size > 2300, key);
  seen.add(key);
}
test('the three games ship complete voice sets with no generation handler', () => {
  const duel = read('duel.js');
  for(const file of ['spelling.js','duel.js','connect4.js']) assert.doesNotMatch(read(file), /api\/(tts|sfx)|api\.elevenlabs/i);
  for(const file of ['tts','sfx']) assert.ok(!existsSync(new URL('../api/'+file+'.js',import.meta.url)));
  const [dictionary, manifest] = vm.runInNewContext(read('dictionary.js')+'\n'+read('bee-audio.js')+'\n[Object.values(DICTIONARY).flat(), BEE_AUDIO]');
  const lines = vm.runInNewContext(duel.slice(duel.indexOf('const hunterVoiceLines'),duel.indexOf('const HunterVoice ='))+'\nhunterVoiceLines');
  // Changing the order or the script needs matching recordings.
  const checksum = createHash('sha256').update(JSON.stringify([dictionary,manifest,lines])).digest('hex');
  assert.equal(checksum, '8f598d761195cf9b6ab5510c892a07a7efcd65b390225d612e808b3d867981bf');
  assert.equal(dictionary.length,manifest.length);
  for(const row of manifest) ['words','definitions','sentences','spelled'].forEach((name,i)=>clip('bee/'+name+'-'+row[i]));
  for(const cue of ['correct','wrong','tie','timeout','first','last','win']) clip('bee/'+cue);
  for(const voice of ['p1','p2','p3']) for(const [group,items] of Object.entries(lines)) items.forEach((_,i)=>clip('hunt/'+voice+'-'+group+'-'+i));
  for(const sound of ['win','drop','draw','error']) clip('four/'+sound);
  assert.equal(seen.size,2078);
});
