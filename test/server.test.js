import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const PORT = 4871;
const URL_ = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, ['server/index.js'], { cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PORT: String(PORT) } });
  server.stderr.pipe(process.stderr);
  await once(server.stdout, 'data');
});
after(() => server.kill());

/** A player at the other end of a real socket, keeping everything it was ever sent. */
async function connect() {
  const socket = new WebSocket(`ws://127.0.0.1:${PORT}/live`);
  const heard = [];
  const waiting = new Map();
  let n = 0;
  const me = {
    socket, heard, view: null, bye: null,
    ask: (action, details) => new Promise((resolve, reject) => {
      waiting.set(++n, { resolve, reject });
      socket.send(JSON.stringify({ n, do: action, with: details }));
    }),
    until: async (test_) => {
      for (let i = 0; i < 600; i++) {
        if (test_(me)) return;
        await new Promise((r) => setTimeout(r, 20));
      }
      throw new Error('Waited too long');
    },
  };
  socket.on('message', (raw) => {
    heard.push(String(raw));
    const message = JSON.parse(raw);
    if (message.view) me.view = message.view;
    if (message.bye) me.bye = message.bye;
    if (message.re) {
      const { resolve, reject } = waiting.get(message.re);
      if ('no' in message) reject(new Error(message.no));
      else resolve(message.ok);
    }
  });
  await once(socket, 'open');
  return me;
}

async function table(settings = {}) {
  const people = await Promise.all([connect(), connect(), connect()]);
  const [sam, ana, ben] = people;
  const { code, token } = await sam.ask('create', { name: 'Sam' });
  Object.assign(sam, { token });
  Object.assign(ana, await ana.ask('join', { code, name: 'Ana' }));
  Object.assign(ben, await ben.ask('join', { code: code.toLowerCase(), name: 'Ben' }));
  for (const [key, value] of Object.entries({ laps: 1, ...settings })) await sam.ask('set', { key, value });
  await sam.ask('start');
  await ben.until((p) => p.view.phase === 'deal');
  return { people, sam, ana, ben, code };
}

const now = ({ people, sam }) => people.find((p) => p.view.you === sam.view.round.turn);

async function begin(g) {
  for (const p of g.people) await p.ask('ready');
  await g.sam.until((p) => p.view.phase === 'hints');
  await new Promise((r) => setTimeout(r, 3900));
}

test('a whole round over the network, and the thing is never sent to the Ugly Duckling', { timeout: 40_000 }, async () => {
  const g = await table();
  const odd = g.people.find((p) => p.view.round.role === 'duckling');
  const flock = g.people.filter((p) => p !== odd);
  const { thing } = flock[0].view.round;
  assert.ok(thing && flock[1].view.round.thing === thing);
  await begin(g);
  for (let i = 0; i < 3; i++) {
    const p = now(g);
    await p.ask('hint', { text: `hint ${i}` });
    await g.sam.until((s) => s.view.round.hints.length === i + 1);
    await new Promise((r) => setTimeout(r, 2100));
  }
  await g.sam.until((p) => p.view.phase === 'vote');
  await flock[0].ask('say', { text: 'I have a feeling' });
  for (const p of flock) await p.ask('vote', { id: odd.view.you });
  assert.ok(!odd.heard.join().includes('"ballots"'), 'votes are secret until they’re all in');
  await odd.ask('vote', { id: flock[0].view.you });
  await odd.until((p) => p.view.phase === 'guess');
  assert.ok(!odd.heard.join().includes(JSON.stringify(thing)), 'the thing stays with the flock');
  assert.ok(!flock[0].heard.filter((m) => !m.includes('"phase":"guess"')).join().includes('"duckling":"p'), 'and nobody was told who it was');
  await new Promise((r) => setTimeout(r, 4400));
  await odd.ask('guess', { text: thing });
  await flock[0].until((p) => p.view.phase === 'over');
  assert.equal(flock[0].view.round.result.how, 'guessed');
  for (const p of g.people) p.socket.close();
});

test('a dropped player keeps their seat and their card, and only their own token opens it', async () => {
  const { people, ana, ben, code } = await table();
  const { role, thing } = ana.view.round;
  ana.socket.terminate();
  await ben.until((p) => p.view.players.find((q) => q.name === 'Ana').online === false);
  const back = await connect();
  assert.deepEqual(await back.ask('resume', { code, token: 'guess' }), { back: false });
  assert.equal((await back.ask('resume', { code, token: ana.token })).back, true);
  assert.deepEqual([back.view.you, back.view.round.role, back.view.round.thing], [ana.view.you, role, thing]);
  const elsewhere = await connect();
  await elsewhere.ask('resume', { code, token: ana.token });
  await back.until((p) => p.bye === 'elsewhere');
  for (const p of [...people, elsewhere]) p.socket.close();
});

test('removing someone tells them, and frees their seat', async () => {
  const { people, sam, ana, ben } = await table();
  await assert.rejects(ana.ask('kick', { id: ben.view.you }), /host/);
  await sam.ask('kick', { id: ben.view.you });
  await ben.until((p) => p.bye === 'removed');
  await assert.rejects(ben.ask('hint', { text: 'hi' }), /not in a game/);
  for (const p of people) p.socket.close();
});

test('voice hints upload on your turn, play back, and support the partial requests iPhones make', { timeout: 20_000 }, async () => {
  const g = await table();
  const { code } = g;
  await begin(g);
  const mine = now(g);
  const other = g.people.find((p) => p !== mine);
  const sound = Buffer.from('RIFF-pretend-this-is-a-recording');
  const post = (token, type = 'audio/wav', body = sound) => fetch(`${URL_}/voice/${code}`, {
    method: 'POST', body, headers: { 'Content-Type': type, 'X-Seat': token, 'X-Clip': JSON.stringify({ seconds: 2.34, bars: [10, 200, -5, 'x'] }) },
  });
  assert.equal((await post('nobody')).status, 403);
  assert.equal((await post(other.token)).status, 409, 'not their turn');
  assert.equal((await post(mine.token, 'text/html')).status, 415);
  assert.equal((await post(mine.token, 'audio/wav', Buffer.alloc(1100 * 1024))).status, 413);
  assert.equal((await post(mine.token, 'audio/mp4', Buffer.alloc(0))).status, 400);
  const { id } = await (await post(mine.token)).json();
  await mine.ask('hint', { voice: { id } });
  await other.until((p) => p.view.round.hints.length === 1);
  assert.deepEqual(other.view.round.hints[0].voice, { id, seconds: 2.3, bars: [10, 100, 0, 0] });
  const whole = await fetch(`${URL_}/voice/${code}/${id}`);
  assert.deepEqual(Buffer.from(await whole.arrayBuffer()), sound);
  const part = await fetch(`${URL_}/voice/${code}/${id}`, { headers: { Range: 'bytes=0-3' } });
  assert.deepEqual([part.status, part.headers.get('content-range'), await part.text()], [206, `bytes 0-3/${sound.length}`, 'RIFF']);
  for (const p of g.people) p.socket.close();
});

test('serves the page, and nothing outside the public folder', async () => {
  for (const path of ['/', '/BCDG', '/test', '/app.js', '/healthz']) assert.equal((await fetch(URL_ + path)).status, 200, path);
  for (const path of ['/nothing-here', '/..%2fserver%2froom.js', '/%2e%2e/package.json', '/%E0%A4%A', '/fonts']) assert.equal((await fetch(URL_ + path)).status, 404, path);
  const first = await fetch(`${URL_}/style.css`);
  assert.equal((await fetch(`${URL_}/style.css`, { headers: { 'If-None-Match': first.headers.get('etag') } })).status, 304);
});

test('shrugs off nonsense', async () => {
  const player = await connect();
  for (const junk of ['', '{', 'null', '[]', '{"do":5}', '{"do":"constructor"}', '{"do":"__proto__"}']) player.socket.send(junk);
  await assert.rejects(player.ask('hint', { text: 'hi' }), /not in a game/);
  await assert.rejects(player.ask('join', { code: 'ZZZZ', name: 'Ana' }), /No game with that code/);
  await assert.rejects(player.ask('create', { name: '' }), /name first/);
  const { code } = await player.ask('create', { name: { toString: 'no' } }).catch(() => ({}));
  assert.ok(code === undefined || typeof code === 'string');
  await assert.rejects(Promise.all(Array.from({ length: 60 }, () => player.ask('look', { code: 'ZZZZ' }))), /Slow down/);
  player.socket.close();
});
