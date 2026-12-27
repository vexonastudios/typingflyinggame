import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../runner.js', import.meta.url), 'utf8');
const noop = () => {};

function harness(seed = 1) {
  const randomMath = Object.create(Math);
  randomMath.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const context = vm.createContext({
    Math: randomMath,
    window: { AudioContext: class {}, addEventListener: noop },
    document: { getElementById: () => ({ classList: { contains: () => false }, style: {} }) },
    requestAnimationFrame: noop,
    setTimeout: noop,
    localStorage: { getItem: () => null, setItem: noop },
  });
  vm.runInContext(
    source +
      '\nthis.Runner = WordRunner; this.stages = CAMPAIGN_LEVELS; this.overlap = intersect; Object.keys(Sfx).forEach(k => { if (typeof Sfx[k] === "function") Sfx[k] = () => {}; });',
    context,
  );
  const game = Object.create(context.Runner.prototype);
  Object.assign(game, {
    state: 'playing',
    paused: false,
    currentLevel: 1,
    currentDifficulty: 'Medium',
    currentTrack: 'Mixed',
    playerCount: 1,
    score: 0,
    combo: 0,
    keys: {},
    progress: { maxLevelCleared: 0, clearedLevels: {} },
    reviewPrompts: [],
    availablePrompts: {},
    visualTime: 0,
    accumulator: 0,
    _updateHUD: noop,
    _spawnBurst: noop,
    _floatText: noop,
    _renderProgressPanels: noop,
    _syncHarvestMeterUi: noop,
    _saveProgress: noop,
  });
  game._clearWorld();
  game.levelStats = game._newStats();
  game.campaignStats = game._newStats();
  return { game, context };
}

function player(overrides = {}) {
  return {
    id: 1,
    x: 160,
    y: 452,
    w: 32,
    h: 48,
    vx: 0,
    vy: 0,
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    lives: 3,
    grounded: true,
    jumpReleased: true,
    coyote: 0,
    jumpBuffer: 0,
    jumpCount: 0,
    jumpCutAllowed: false,
    bootTimer: 0,
    invincibleTimer: 0,
    rope: null,
    ropeCooldown: 0,
    squash: 1,
    animTime: 0,
    trailFrames: [],
    coinsCollected: 0,
    dead: false,
    ...overrides,
  };
}

test('academic level filters question difficulty, while every field always mixes subjects', () => {
  const { game, context } = harness();
  for (const band of ['Easy', 'Medium', 'Hard']) {
    for (const stage of context.stages) {
      game.currentTrack = 'Math'; // Old callers cannot re-enable a single-subject mode.
      const pool = game._buildPromptPool(band, stage);
      assert.deepEqual([...new Set(pool.map((p) => p.track))].sort(), [
        'Language',
        'Math',
        'Science',
        'World',
      ]);
      assert.ok(pool.every((p) => p.band === band));
      assert.ok(pool.every((p) => !p.w.includes(p.a) && new Set(p.w).size === 2));
    }
  }
});

test('gameplay is balanced independently of the academic selection', () => {
  const { game } = harness();
  game.gameplayDifficulty = 'Master';
  game.currentDifficulty = 'Hard';
  assert.equal(game._getGameConfig().lives, 3);
  assert.equal(game._getGameConfig().speedMultiplier, 1);
});

test('jump remains available briefly after leaving a ledge, but cannot be repeated in air', () => {
  const { game } = harness();
  const p = player();
  game._updateJumpIntent(p, 1 / 60);
  p.grounded = false;
  game.keys[p.up] = true;
  game._updateJumpIntent(p, 0.06);
  assert.equal(game._consumeBufferedJump(p), true);
  assert.equal(p.vy, -780);
  game.keys[p.up] = false;
  game._updateJumpIntent(p, 1 / 60);
  game.keys[p.up] = true;
  game._updateJumpIntent(p, 1 / 60);
  assert.equal(game._consumeBufferedJump(p), false);
  const late = player({ grounded: false, coyote: 0.11 });
  game._updateJumpIntent(late, 0.12);
  assert.equal(game._consumeBufferedJump(late), false);
});

test('a jump pressed just before landing is buffered; an old press expires', () => {
  const { game } = harness();
  const p = player({ grounded: false, vy: 100 });
  game.keys[p.up] = true;
  game._updateJumpIntent(p, 1 / 60);
  assert.equal(game._consumeBufferedJump(p), false);
  game._updateJumpIntent(p, 0.06);
  p.grounded = true;
  assert.equal(game._consumeBufferedJump(p), true);
  const late = player({ grounded: false });
  game._updateJumpIntent(late, 1 / 60);
  game._updateJumpIntent(late, 0.15);
  late.grounded = true;
  assert.equal(game._consumeBufferedJump(late), false);
});

test('holding jump gives more height, without auto-jumping on the next landing', () => {
  const { game } = harness();
  const peak = (release) => {
    const p = player({ y: 0 });
    game.keys[p.up] = true;
    game._updateJumpIntent(p, 1 / 60);
    game._consumeBufferedJump(p);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      if (i === release) game.keys[p.up] = false;
      game._updateJumpIntent(p, 1 / 60);
      p.vy += 1600 / 60;
      p.y += p.vy / 60;
      top = Math.min(top, p.y);
    }
    return top;
  };
  assert.ok(peak(60) < peak(3) - 70);
  const p = player();
  game.keys[p.up] = true;
  game._updateJumpIntent(p, 1 / 60);
  game._consumeBufferedJump(p);
  p.grounded = true;
  game._updateJumpIntent(p, 1 / 60);
  assert.equal(game._consumeBufferedJump(p), false);
});

test('double-jump boots allow exactly one extra jump', () => {
  const { game } = harness();
  const p = player({ grounded: false, jumpCount: 1, bootTimer: 10, jumpBuffer: 0.1 });
  assert.equal(game._consumeBufferedJump(p), true);
  assert.equal(p.jumpCount, 2);
  p.jumpBuffer = 0.1;
  assert.equal(game._consumeBufferedJump(p), false);
});

test('a quick touch tap between simulation frames still queues a jump', () => {
  const { game } = harness();
  const p = player();
  game.players = [p];
  game._setKey('ArrowUp', true);
  game._setKey('ArrowUp', false);
  game._updateJumpIntent(p, 1 / 60);
  assert.equal(game._consumeBufferedJump(p), true);
  assert.equal(p.vy, -780);
});

test('all 15 fields generate three supported, unobstructed upper-route baskets', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { game, context } = harness(seed);
    for (let level = 1; level <= 15; level++) {
      game.currentLevel = level;
      game._clearWorld();
      game._generateLevel();
      assert.equal(game.harvestBaskets.length, 3, `seed ${seed}, level ${level}`);
      for (const basket of game.harvestBaskets) {
        assert.ok(
          game.platforms.some(
            (p) =>
              p.active &&
              !p.isGate &&
              !p.vx &&
              !p.vy &&
              basket.x >= p.x &&
              basket.x + basket.w <= p.x + p.w &&
              basket.y + 42 === p.y,
          ),
        );
        assert.ok(!game.platforms.some((p) => p.active && context.overlap(basket, p)));
        assert.ok(!game.spikes.some((p) => context.overlap(basket, p)));
        assert.ok(!game.timedHazards.some((p) => context.overlap(basket, p)));
        assert.ok(!game.hearts.some((p) => context.overlap(basket, p)));
        assert.ok(!game.powerups.some((p) => context.overlap(basket, p)));
      }
      assert.ok(
        game.coins.every(
          (c) => !game.platforms.some((p) => p.active && !p.isGate && context.overlap(c, p)),
        ),
      );
    }
  }
});

test('clearing gates advances a supported checkpoint and a solo respawn returns there', () => {
  const { game } = harness();
  game._generateLevel();
  game._activateCheckpoint(game.gates[1]);
  assert.equal(game.checkpoint.gateIndex, 1);
  const expected = { ...game.checkpoint };
  game._activateCheckpoint(game.gates[0]);
  assert.equal(game.checkpoint.x, expected.x);
  const p = player({ x: expected.x + 1500, y: 780 });
  game.players = [p];
  game._killPlayer(p);
  assert.equal(p.x, expected.x);
  assert.equal(p.y, expected.y - 2);
  assert.equal(p.lives, 2);
  assert.ok(p.x > game.cameraX && p.x < game.cameraX + 1200);
});

test('a real jump into a correct answer block opens the gate and records its checkpoint', () => {
  const { game } = harness();
  game._generateLevel();
  const gate = game.gates[0],
    block = gate.blocks.find((b) => b.isCorrect);
  const p = player({ x: block.x + 50, y: 412 });
  game.players = [p];
  game.cameraX = p.x - 350;
  game._setKey(p.up, true);
  for (let i = 0; i < 30; i++) game._update(1 / 60);
  assert.equal(gate.cleared, true);
  assert.equal(gate.wall.active, false);
  assert.equal(game.levelStats.correct, 1);
  assert.equal(game.checkpoint.gateIndex, 0);
});

test('each review boss still takes its full sequence of correct answers before opening the finish', () => {
  for (const level of [5, 10, 15]) {
    const { game } = harness(level);
    game.currentLevel = level;
    game._generateLevel();
    const p = player();
    game.players = [p];
    const health = game.bossHealth;
    for (let i = 0; i < health; i++) {
      assert.equal(game.goalFlag, null);
      game._hitBossBlock(
        game.bossGate.blocks.find((b) => b.isCorrect),
        p,
      );
    }
    assert.equal(game.bossHealth, 0);
    assert.ok(game.goalFlag);
    assert.equal(game.levelStats.correct, health);
  }
});

test('recording a clear preserves earlier progress and only unlocks the next field', () => {
  const { game, context } = harness();
  game.progress = {
    maxLevelCleared: 4,
    selectedCosmeticId: 'ribbon',
    clearedLevels: { 1: { bestScore: 800 } },
  };
  game.currentLevel = 5;
  game.score = 100;
  game._recordLevelClear(context.stages[4], 50);
  assert.equal(game.progress.maxLevelCleared, 5);
  assert.equal(game.progress.clearedLevels[1].bestScore, 800);
  assert.equal(game.progress.selectedCosmeticId, 'ribbon');
  assert.ok(!game._mapNodeHtml(context.stages[5], 5, true).includes('disabled'));
  assert.ok(game._mapNodeHtml(context.stages[6], 5, true).includes('disabled'));
});

test('co-op catch-up keeps an offscreen player with their teammate', () => {
  const { game } = harness();
  game._generateLevel();
  const a = player({ x: 900 });
  const b = player({ id: 2, x: -1000, y: 780 });
  game.players = [a, b];
  game.cameraX = 300;
  game._keepCoopPlayerInViewport(b, 1 / 60);
  assert.ok(b.x >= game.cameraX && b.x < game.cameraX + 1200);
  assert.ok(b.y < 600 && b.invincibleTimer > 0);
});

test('baskets score once, and collecting all three rewards both active players', () => {
  const { game } = harness();
  game._generateLevel();
  const p = player(),
    teammate = player({ id: 2 });
  game.players = [p, teammate];
  for (const basket of game.harvestBaskets) game._collectBasket(basket, p);
  assert.equal(game.score, 900);
  assert.equal(p.lives, 4);
  assert.equal(teammate.lives, 4);
  game._collectBasket(game.harvestBaskets[0], p);
  assert.equal(game.score, 900);
  assert.equal(p.lives, 4);
});

test('fixed-step simulation advances equally at 30, 60, and 144 rendering FPS', () => {
  const totals = [30, 60, 144].map((fps) => {
    const { game } = harness();
    let steps = 0;
    game._update = () => steps++;
    game._draw = noop;
    game.lastTs = 1000;
    for (let i = 1; i <= fps * 2; i++) game._loop(1000 + (i * 1000) / fps);
    return steps;
  });
  for (const steps of totals) assert.ok(Math.abs(steps - 120) <= 1);
  assert.ok(Math.max(...totals) - Math.min(...totals) <= 1);
});

test('pause and the family timer stop simulation and clear accumulated time', () => {
  const { game, context } = harness();
  let steps = 0;
  game._update = () => steps++;
  game._draw = noop;
  game.lastTs = 1000;
  game.paused = true;
  game.accumulator = 0.1;
  game._loop(1100);
  assert.equal(steps, 0);
  assert.equal(game.accumulator, 0);
  game.paused = false;
  context.document.getElementById = () => ({ classList: { contains: () => true } });
  game._loop(1200);
  assert.equal(steps, 0);
  assert.equal(game.accumulator, 0);
});

test('the optional outfit is visual only and disappears when access ends',()=>{
  const { game, context }=harness();
  game.orchard=true;
  assert.equal(game._selectedCosmetic().id,'classic');
  context.window.FamilyRecords={hasOutfit:()=>true};
  assert.equal(game._selectedCosmetic().id,'orchard');
  context.window.FamilyRecords={hasOutfit:()=>false};
  assert.equal(game._selectedCosmetic().id,'classic');
  assert.equal(game.progress.maxLevelCleared,0);
});
