import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POINTS, Refused, Room } from '../server/room.js';
import { categories } from '../server/things.js';
import { matches, mentions } from '../server/words.js';

/** A room whose clock only moves when told to. */
function setUp(count = 4, random = Math.random) {
  let now = 0;
  const timers = new Set();
  const effects = [];
  const room = new Room('TEST', {
    now: () => now,
    random,
    notify: (list) => effects.push(...list),
    later: (ms, run) => {
      const timer = { at: now + ms, run };
      timers.add(timer);
      return () => timers.delete(timer);
    },
  });
  const pass = (ms) => {
    const end = now + ms;
    for (;;) {
      const next = [...timers].filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      timers.delete(next);
      now = Math.max(now, next.at);
      next.run();
    }
    now = end;
  };
  const people = Array.from({ length: count }, (_, i) => room.join(`P${i + 1}`));
  const g = { room, people, pass, effects, timers, host: people[0] };
  g.turn = () => room.players.get(room.round.order[room.round.at]);
  g.duckling = () => room.players.get(room.round.ducklingId);
  g.flock = () => people.filter((p) => !p.gone && p !== g.duckling() && room.round.order.includes(p.id));
  g.start = (settings = {}) => {
    for (const [key, value] of Object.entries(settings)) room.act(g.host, 'set', { key, value });
    room.act(g.host, 'start');
  };
  g.toHints = () => { for (const p of people) if (room.phase === 'deal' && !p.gone) room.act(p, 'ready'); pass(4000); };
  g.toVote = () => {
    if (room.phase === 'deal') g.toHints();
    while (room.phase === 'hints') { room.act(g.turn(), 'hint', { text: 'hmm' }); pass(2200); }
  };
  g.catchThem = () => {
    g.toVote();
    for (const p of g.flock()) room.act(p, 'vote', { id: g.duckling().id });
    room.act(g.duckling(), 'vote', { id: g.flock()[0].id });
    pass(4500);
  };
  return g;
}
const no = (run, pattern) => assert.throws(run, (e) => e instanceof Refused && pattern.test(e.message));

test('everyone but the Ugly Duckling is told the thing, and nothing gives them away', () => {
  const g = setUp();
  g.start();
  for (const stage of ['toHints', 'toVote']) {
    for (const p of g.people) {
      const { round } = g.room.viewFor(p);
      assert.equal(round.role, p === g.duckling() ? 'duckling' : 'duck');
      assert.equal(round.thing, p === g.duckling() ? null : g.room.round.thing.name);
      assert.equal(round.duckling, null);
      assert.equal(round.tally, null);
    }
    assert.ok(!JSON.stringify(g.room.viewFor(g.duckling())).includes('ducklingId'));
    g[stage]();
  }
});

test('hiding the category hides it from the Ugly Duckling and from anyone watching', () => {
  const g = setUp();
  g.start({ showCategory: false });
  const late = g.room.join('Late');
  assert.equal(g.room.viewFor(g.duckling()).round.category, null);
  assert.equal(g.room.viewFor(late).round.category, null);
  assert.equal(g.room.viewFor(late).round.thing, null);
  assert.ok(g.room.viewFor(g.flock()[0]).round.category);
});

test('turns go clockwise from whoever is picked, for as many laps as chosen', () => {
  const g = setUp(5);
  g.start({ laps: 2 });
  g.toHints();
  const seats = g.people.map((p) => p.id);
  const from = seats.indexOf(g.turn().id);
  g.toVote();
  const expected = Array.from({ length: 10 }, (_, i) => seats[(from + i) % 5]);
  assert.deepEqual(g.room.round.hints.map((h) => h.by), expected);
});

test('only the player whose turn it is can give a hint, once their clock starts', () => {
  const g = setUp();
  g.start();
  for (const p of g.people) g.room.act(p, 'ready');
  no(() => g.room.act(g.turn(), 'hint', { text: 'x' }), /about to start/);
  g.pass(4000);
  no(() => g.room.act(g.people.find((p) => p !== g.turn()), 'hint', { text: 'x' }), /isn’t your turn/);
  no(() => g.room.act(g.turn(), 'hint', { text: '  ' }), /Type a hint/);
});

test('when time runs out, what was typed is sent, or the turn is missed', () => {
  const g = setUp();
  g.start({ turn: 15 });
  g.toHints();
  g.room.act(g.turn(), 'draft', { n: g.room.round.turns, text: 'half a hi' });
  g.pass(15_000 + 799);
  assert.equal(g.room.round.hints.length, 0);
  g.pass(1);
  assert.equal(g.room.round.hints[0].text, 'half a hi');
  g.pass(2200 + 15_800);
  assert.equal(g.room.round.hints[1].missed, true);
});

test('a recording gets extra time to arrive, but not for ever', () => {
  const g = setUp();
  g.start({ turn: 15 });
  g.toHints();
  const who = g.turn();
  g.room.act(who, 'draft', { n: g.room.round.turns, busy: true });
  g.pass(15_000);
  g.room.act(who, 'draft', { n: g.room.round.turns, busy: true, last: true });
  g.pass(3000);
  g.room.clips.set('c', { id: 'c', by: who.id, seconds: 5, bars: [] });
  g.room.act(who, 'hint', { voice: { id: 'c' } });
  assert.equal(g.room.round.hints[0].voice.seconds, 5);
  assert.equal(g.room.viewFor(who).clock.toGo, 5900); // the next turn waits while it plays

  g.pass(5900);
  g.room.act(g.turn(), 'draft', { n: g.room.round.turns, busy: true });
  g.pass(15_000 + 6999);
  assert.equal(g.room.round.hints.length, 1);
  g.pass(1);
  assert.equal(g.room.round.hints[1].missed, true);
});

test('the flock can’t say the thing, but the Ugly Duckling isn’t told when they have', () => {
  const g = setUp();
  g.start();
  g.toHints();
  const thing = g.room.round.thing.name;
  while (g.room.phase === 'hints' && g.room.round.lap === 1) {
    const p = g.turn();
    if (p === g.duckling()) g.room.act(p, 'hint', { text: thing });
    else {
      no(() => g.room.act(p, 'hint', { text: `it’s ${thing}` }), /gives it away/);
      g.room.act(p, 'draft', { n: g.room.round.turns, text: thing });
      g.pass(31_000);
      assert.equal(g.room.round.hints.at(-1).missed, true);
    }
    g.pass(2200);
  }
});

test('caught and wrong: the flock score, with a point more for a good vote', () => {
  const g = setUp();
  g.start();
  g.catchThem();
  assert.equal(g.room.phase, 'guess');
  assert.equal(g.room.viewFor(g.duckling()).round.thing, null);
  no(() => g.room.act(g.flock()[0], 'guess', { text: 'x' }), /Only the Ugly/);
  g.room.act(g.duckling(), 'guess', { text: 'zzzz' });
  assert.equal(g.room.round.result.how, 'missed');
  for (const p of g.flock()) assert.equal(g.room.scoreOf(p.id).total, POINTS.flockWins + POINTS.goodVote);
  assert.equal(g.room.scoreOf(g.duckling().id).total, 0);
});

test('the flock can count a wrong guess, and the points move', () => {
  const g = setUp();
  g.start();
  g.catchThem();
  g.room.act(g.duckling(), 'guess', { text: 'zzzz' });
  no(() => g.room.act(g.duckling(), 'allow'), /up to the others/);
  const [a, b] = g.flock();
  g.room.act(a, 'allow');
  assert.equal(g.room.round.result.how, 'missed');
  g.room.act(b, 'allow');
  assert.equal(g.room.round.result.how, 'guessed');
  assert.equal(g.room.scoreOf(g.duckling().id).total, POINTS.guessed);
  assert.equal(g.room.scoreOf(a.id).total, POINTS.goodVote);
  assert.equal(g.room.scoreOf(a.id).spots, 1);
});

test('a last guess still being typed at zero counts', () => {
  const g = setUp();
  g.start();
  g.catchThem();
  g.room.act(g.duckling(), 'draft', { n: g.room.round.turns, text: g.room.round.thing.name });
  g.pass(31_000);
  assert.equal(g.room.round.result.how, 'guessed');
});

test('a tie gets one runoff between the tied, and a second tie lets them get away', () => {
  const g = setUp(4);
  g.start();
  g.toVote();
  const [a, b, c, d] = g.people;
  const split = () => {
    g.room.act(a, 'vote', { id: b.id });
    g.room.act(b, 'vote', { id: a.id });
    g.room.act(c, 'vote', { id: a.id });
    g.room.act(d, 'vote', { id: b.id });
  };
  split();
  assert.deepEqual([...g.room.round.vote.among].sort(), [a.id, b.id]);
  no(() => g.room.act(a, 'vote', { id: c.id }), /ones who tied/);
  no(() => g.room.act(a, 'vote', { id: a.id }), /yourself/);
  split();
  assert.equal(g.room.round.result.how, 'escaped');
  assert.equal(g.room.scoreOf(g.duckling().id).total, POINTS.escaped);
});

test('nobody voting lets the Ugly Duckling get away', () => {
  const g = setUp();
  g.start();
  g.toVote();
  g.pass(60_000);
  assert.equal(g.room.round.result.how, 'escaped');
});

test('people leaving at any point never leaves a round stuck', () => {
  for (let seed = 0; seed < 400; seed++) {
    const g = setUp(6);
    g.start({ laps: 1 });
    const steps = seed % 14;
    if (steps > 0) g.toHints();
    for (let i = 1; i < steps && g.room.phase === 'hints'; i++) { g.room.act(g.turn(), 'hint', { text: 'x' }); g.pass(2200); }
    if (g.room.phase === 'vote' && steps % 2) g.room.act(g.people[1], 'vote', { id: g.people[2].id });
    const order = [...g.people].sort(() => Math.random() - 0.5);
    for (const p of order.slice(0, 1 + (seed % 4))) {
      const wasDuckling = p === g.duckling();
      const running = g.room.isRunning();
      g.room.act(p, 'leave');
      if (running && wasDuckling) assert.equal(g.room.round.result.how, 'left');
      if (g.room.phase === 'hints') assert.ok(!g.turn().gone);
      g.people.forEach((q) => !q.gone && g.room.viewFor(q));
    }
    g.pass(10 * 60_000);
    assert.equal(g.room.phase, 'over');
  }
});

test('newcomers watch until the next round', () => {
  const g = setUp();
  g.start();
  g.toVote();
  const late = g.room.join('Late');
  no(() => g.room.act(late, 'vote', { id: g.people[0].id }), /watching/);
  g.pass(60_000);
  g.room.act(g.host, 'next');
  assert.ok(g.room.round.order.includes(late.id));
});

test('a game ends after the chosen rounds, and nothing comes up twice', () => {
  const g = setUp(3);
  const seen = new Set();
  g.start({ rounds: 12, categories: ['food'] });
  for (let i = 1; i <= 12; i++) {
    seen.add(g.room.round.thing.name);
    g.toVote();
    g.pass(60_000);
    g.room.act(g.host, 'next');
  }
  assert.equal(seen.size, 12);
  assert.equal(g.room.phase, 'final');
  g.room.act(g.host, 'playAgain');
  assert.equal(g.room.phase, 'lobby');
  g.start();
  assert.equal(g.room.scoreOf(g.host.id).total, 0);
});

test('only the host changes settings, and only to real choices', () => {
  const g = setUp();
  no(() => g.room.act(g.people[1], 'set', { key: 'turn', value: 15 }), /Only the host/);
  no(() => g.room.act(g.host, 'set', { key: 'turn', value: 1 }), /one of the choices/);
  no(() => g.room.act(g.host, 'set', { key: 'categories', value: ['nope'] }), /at least one/);
  no(() => g.room.act(g.host, 'set', { key: 'constructor', value: 1 }), /one of the choices/);
});

test('guesses: other names, plurals and small slips count, other things don’t', () => {
  const find = (name) => {
    const category = categories.find((c) => c.things.some((t) => t.name === name));
    return [category.things.find((t) => t.name === name), category.things];
  };
  const right = [['Subway', 'the metro'], ['The Lion King', 'lion king'], ['Pancakes', 'pancake'], ['Elephant', 'elefant'], ['Spider-Man', 'spiderman'], ['Omelette', 'omlette'], ['E.T.', 'et'], ['Bus', 'buses'], ['Couch', 'SOFA!'], ['Toy Story', 'toy storey']];
  const wrong = [['Boots', 'boats'], ['Goat', 'boat'], ['Cat', 'bat'], ['Toy Story', 'toy story 2'], ['Skateboarding', 'skiing'], ['Pizza', ''], ['Pizza', '???'], ['Bow tie', 'tie']];
  for (const [name, guess] of right) assert.ok(matches(guess, ...find(name)), `${guess} should be ${name}`);
  for (const [name, guess] of wrong) assert.ok(!matches(guess, ...find(name)), `${guess} should not be ${name}`);
});

test('every category is well formed, and every thing can be guessed', () => {
  const ids = new Set();
  for (const { id, things } of categories) {
    assert.ok(!ids.has(id) && things.length >= 20);
    ids.add(id);
    const names = things.flatMap((t) => [t.name, ...t.also].map((n) => n.toLowerCase()));
    assert.equal(new Set(names).size, names.length, `${id} repeats something`);
    for (const thing of things) for (const name of [thing.name, ...thing.also]) assert.ok(matches(name, thing, things), name);
  }
});

test('mentions finds the thing inside a hint, but only as whole words', () => {
  const pizza = { name: 'Pizza', also: [] };
  assert.ok(mentions('I love pizzas!', pizza));
  assert.ok(mentions('a hot-dog stand', { name: 'Hot dog', also: [] }));
  assert.ok(!mentions('scattered', { name: 'Cat', also: [] }));
  assert.ok(!mentions('very hot', { name: 'Hot dog', also: [] }));
});
