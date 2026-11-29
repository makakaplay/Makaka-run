import assert from 'node:assert/strict';
import test from 'node:test';
import { Course, laneX, reachable, laneHeight, requiredMove } from '../src/course.ts';
import { Run } from '../src/run.ts';
import { dailyKey, finishRun, parseSave, freshSave, buySkin } from '../src/save.ts';

test('base speed increases from the first tick and keeps increasing in long runs', () => {
  for(const mode of ['classic','hardcore','relax','daily']){
    const run=new Run(mode, 42, {});
    assert.equal(run.speed, {classic:14,hardcore:19,relax:12,daily:16}[mode]);
    for(let i=0;i<60*120;i++){
      const previous=run.speed;
      run.invulnerable=1;
      delete run.effects.rush;
      run.tick(1/120);
      assert.ok(run.speed>previous, mode);
      run.events.length=0;
    }
    assert.ok(run.speed<34);
  }
});

test('jetpack rises smoothly then falls under gravity when the charge expires', () => {
  const run=new Run('classic', 42, {});
  run.effects.wings=1;
  run.tick(1/120);
  assert.ok(run.height>0&&run.height<.5);
  for(let i=0;i<120;i++) run.tick(1/120);
  assert.ok(!run.effects.wings);
  assert.ok(run.height>3);
  assert.ok(run.invulnerable>.5);
  for(let i=0;i<75;i++) run.tick(1/120);
  assert.equal(run.height,0);
});

test('deterministic course uses the seed and exposes a traversable witness', () => {
  for (let seed = 0; seed < 1500; seed++) {
    const a = new Course(seed, true);
    const b = new Course(seed, true);
    let last;
    for (let i = 0; i < 75; i++) {
      const row = a.next();
      assert.deepEqual(row, b.next());
      assert.ok(reachable(row, last).includes(row.safe), `seed ${seed} row ${i}`);
      last = row;
    }
  }
  assert.notDeepEqual(new Course(123).next(), new Course(124).next());
});

test('reachable rejects a two-lane crossing with insufficient time', () => {
  const prev = { at: 10, safe: 0, cells: ['open', 'wall', 'wall'] };
  assert.deepEqual(reachable({ at: 13, cells: ['wall', 'wall', 'open'] }, prev), []);
});

test('the first kilometre includes denser encounters and all three new obstacle types', () => {
  const kinds = new Set();
  let obstacles = 0;
  for (let seed=0;seed<16;seed++){
    const course=new Course(seed);
    for(let row=course.next();row.at<1000;row=course.next()){
      row.cells.filter(cell=>cell!=='open').forEach(cell=>kinds.add(cell));
      obstacles+=row.cells.filter(cell=>cell!=='open').length+(row.decks?.length??0);
    }
  }
  assert.ok(obstacles/16>=95, `only ${obstacles/16} obstacles per kilometre`);
  for(const kind of ['barrel','beam','pillar']) assert.ok(kinds.has(kind),kind);
});

test('hardcore witness drives the real movement and collision engine beyond 2 km', () => {
  for (let seed = 0; seed < 100; seed++) {
    const run = new Run('hardcore', seed, {});
    const acted = new Set();
    while (run.distance < 2200 && !run.over) {
      const row = run.rows.find(r => r.at > run.distance + 1);
      if (row && row.at - run.distance < run.speed * .39 && !acted.has(row.at)) {
        if (run.lane < row.safe) run.input('right');
        if (run.lane > row.safe) run.input('left');
        const cell = row.cells[row.safe];
        const move=requiredMove(cell);
        if(move==='jump'||move==='slide') run.input(move);
        acted.add(row.at);
      }
      run.tick(1 / 120);
    }
    assert.ok(run.distance >= 2200, `seed ${seed} stopped at ${run.distance}`);
    assert.equal(run.hits, 0, `seed ${seed}`);
  }
});

test('jump, air lane change, fast descent, and slide use the same player state', () => {
  const run = new Run('classic', 5, {});
  run.input('jump');
  for (let i = 0; i < 23; i++) run.tick(1 / 120);
  assert.ok(run.altitude > 1);
  run.input('right');
  run.input('slide');
  for (let i = 0; i < 30; i++) run.tick(1 / 120);
  assert.equal(run.lane, 2);
  assert.ok(Math.abs(run.x - laneX(2)) < .15);
  assert.equal(run.altitude, 0);
  assert.ok(run.slide > 0);
});

test('shield survives one impact, relax continues, and Classic gives one paid continue', () => {
  const wall = { at: 5, cells: ['wall', 'wall', 'wall'], safe: 1, items: [], route: null, checked: false };
  const hit = (mode, shield) => {
    const run = new Run(mode, 1, {});
    run.rows.unshift(structuredClone(wall));
    if (shield) run.effects.shield = 10;
    for (let i = 0; i < 80 && !run.over; i++) run.tick(1 / 120);
    return run;
  };
  assert.equal(hit('classic', true).hits, 0);
  assert.equal(hit('relax', false).over, false);
  const classic = hit('classic', false);
  assert.equal(classic.over, true);
  assert.equal(classic.continueRun(), true);
  assert.equal(classic.continueRun(), false);
});

test('route heights ease into and out of a side path', () => {
  const section = { start: 10, end: 40, lane: 2, kind: 'roof' };
  assert.equal(laneHeight(10, laneX(2), [section]), 0);
  assert.ok(laneHeight(22, laneX(2), [section]) > 1);
  assert.equal(laneHeight(22, laneX(1), [section]), 0);
  assert.equal(laneHeight(40, laneX(2), [section]), 0);
});

test('descending onto an obstacle supports travel and a second jump from its top', () => {
  const run = new Run('classic', 1, {});
  addDeck(run,10);
  run.input('jump');
  for (let i=0; i<110 && !run.onDeck; i++) run.tick(1/120);
  assert.equal(run.onDeck, true);
  assert.equal(run.height, .95);
  assert.equal(run.hits, 0);
  const first = run.distance;
  for(let i=0;i<5;i++) run.tick(1/120);
  assert.ok(run.distance > first);
  assert.equal(run.height, .95);
  run.input('jump');
  for(let i=0;i<24;i++) run.tick(1/120);
  assert.ok(run.height > 2.25);
  assert.equal(run.onDeck, false);
});

test('hitting the front of a deck triggers a collision and never lifts the player', () => {
  const run = new Run('hardcore', 1, {});
  addDeck(run,7);
  for(let i=0;i<75 && !run.over;i++) run.tick(1/120);
  assert.equal(run.reason,'crash');
  assert.equal(run.height,0);
  assert.equal(run.onDeck,false);
});

test('running off a deck edge preserves height before gravity pulls the player down', () => {
  const run = new Run('classic', 1, {});
  addDeck(run,10);
  run.input('jump');
  for(let i=0;i<115 && !run.onDeck;i++) run.tick(1/120);
  assert.ok(run.onDeck);
  for(let i=0;i<90 && run.onDeck;i++) run.tick(1/120);
  assert.equal(run.onDeck,false);
  assert.ok(run.height > .8);
  for(let i=0;i<52;i++) run.tick(1/120);
  assert.equal(run.height,0);
});

function addDeck(run, at) {
  run.rows.unshift({at, cells:['open','open','open'], safe:1, items:[], route:null, checked:false,
    decks:[{at,lane:1,kind:'crate'}]});
}

test('a jump from the crate and fast descent land on the higher platform', () => {
  const run = new Run('classic', 1, {});
  addDeck(run,10);
  run.rows[0].decks.push({at:18.6,lane:1,kind:'terrace'});
  run.input('jump');
  for(let i=0;i<110&&!run.onDeck;i++) run.tick(1/120);
  assert.ok(run.onDeck);
  run.input('jump');
  for(let i=0;i<41;i++) run.tick(1/120);
  run.input('slide');
  for(let i=0;i<35&&!run.onDeck;i++) run.tick(1/120);
  assert.equal(run.onDeck,true);
  assert.equal(run.height,1.8);
  assert.equal(run.hits,0);
});

test('Time Attack ends at 120 seconds and Daily seed is stable across time zones', () => {
  const run = new Run('time', 3, {});
  for (let i = 0; i < 120 * 120; i++) {
    run.invulnerable = 1;
    run.tick(1 / 120);
  }
  assert.equal(run.reason, 'time');
  assert.equal(run.elapsed, 120);
  assert.equal(dailyKey(new Date('2026-11-29T23:50:00Z')), '2026-11-29');
});

test('15-minute Relax run recycles route state and survives repeat collisions', () => {
  const run = new Run('relax', 987654321, {});
  for (let i = 0; i < 900 * 120; i++) {
    run.tick(1 / 120);
    run.events.length = 0;
    assert.ok(run.rows.length < 10);
    assert.ok(run.routes.length < 5);
  }
  assert.ok(run.distance > 15000);
  assert.ok(run.hits > 20);
  assert.equal(run.over, false);
});

test('saves restore records by mode, migrate legacy data and reject unsupported schema', () => {
  const save = freshSave();
  finishRun(save, {mode: 'daily', score: 230, bananas: 55, distance: 190, tricks: 2, gold: 1, world: 'jungle', day: '2026-11-29', completed: true});
  const restored = parseSave(JSON.stringify(save));
  assert.equal(restored.records.daily, 230);
  assert.equal(restored.dailyRecords['2026-11-29'], 230);
  assert.equal(restored.records.classic, 0);
  assert.equal(restored.wallet, 55);
  assert.equal(parseSave('{"version":1,"bananas":88}').wallet, 88);
  assert.throws(() => parseSave('{"version":999}'));
  assert.throws(() => parseSave('{"version":2,"wallet":"free"}'));
});

test('purchases spend a balance once and cannot equip locked items', () => {
  const save = freshSave();
  assert.equal(buySkin(save, 'ninja'), false);
  save.wallet = 10000;
  assert.equal(buySkin(save, 'ninja'), true);
  const remaining = save.wallet;
  assert.equal(buySkin(save, 'ninja'), true);
  assert.equal(save.wallet, remaining);
  assert.equal(save.skin, 'ninja');
});
