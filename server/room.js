// The rules of Ugly Duckling. One Room is one group of friends playing round after round.
//
// Nothing in here knows about browsers or sockets. The server passes each player's
// action to act(), and sends everyone viewFor(player) after a change. viewFor is also
// what keeps secrets: the thing only goes to the flock, and nobody is told who the
// Ugly Duckling is until the vote is over.
//
// A round goes like this:
//   deal   everyone looks at their card. All but one of them show the thing.
//   hints  one at a time, clockwise from someone picked at random
//   vote   everyone picks who they think the Ugly Duckling is. A tie gets one runoff.
//   guess  only if they were caught: one try at naming the thing
//   over   the cards are turned up and points are added

import { randomBytes } from 'node:crypto';
import { categories } from './things.js';
import { matches, mentions } from './words.js';

/** What the host can choose in the lobby. The first list is the choices, the second value the default. */
export const SETTINGS = {
  turn: [[15, 30, 45, 60], 30], //  seconds for each hint
  laps: [[1, 2, 3], 2], //          times round the circle before the vote
  vote: [[30, 60, 90, 180], 60], // seconds to talk and vote
  rounds: [[3, 5, 8, 12], 5], //    rounds in a game
  showCategory: [[true, false], true], // whether the Ugly Duckling sees the category
};

export const RULES = {
  minPlayers: 3,
  maxPlayers: 16,
  dealTime: 25_000, //   ms to look at your card, if someone never says they're ready
  firstPause: 4000, //   ms before the first turn, while everyone sees who starts
  readPause: 2200, //    ms to read a hint before the next turn's clock starts
  runoffTime: 30_000,
  unmaskPause: 4500, //  ms of drama between the vote and the Ugly Duckling's guess
  guessTime: 30_000,
  lagGrace: 800, //      ms after zero for the last letters to arrive
  uploadGrace: 7000, //  the same for a voice hint that's still being sent
  hintLength: 120,
  chatLength: 200,
  chatKept: 60,
  nameLength: 16,
};

export const POINTS = {
  escaped: 4, //     Ugly Duckling: the vote didn't land on you
  guessed: 2, //     Ugly Duckling: caught, but you named the thing
  flockWins: 2, //   everyone else: caught, and the guess was wrong
  goodVote: 1, //    everyone else: your last vote was for the Ugly Duckling, whatever happened next
};

const COLOURS = 12;
const AWAY_TOO_LONG = 10 * 60_000;
const EMPTY_TOO_LONG = 30 * 60_000;

/** A move the rules don't allow. The message is shown to the player as it is. */
export class Refused extends Error {}

function refuse(message) {
  throw new Refused(message);
}

function setTimer(ms, run) {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
}

export class Room {
  /**
   * @param {string} code
   * @param {object} [hooks] replaced in the tests to control time and chance
   *   notify(effects)   called after every change; effects drive sounds and animations
   */
  constructor(code, { notify = () => {}, later = setTimer, now = Date.now, random = Math.random } = {}) {
    Object.assign(this, { code, notify, later, now, random });
    this.players = new Map(); // in the order they sit round the pond, clockwise
    this.seats = 0;
    this.hostId = null;
    this.settings = Object.fromEntries(Object.entries(SETTINGS).map(([key, [, usual]]) => [key, usual]));
    this.settings.categories = categories.map((c) => c.id);
    this.phase = 'lobby'; // lobby -> (deal -> hints -> vote -> guess -> over) x rounds -> final
    this.round = null;
    this.played = 0; //     rounds started in this game
    this.scores = new Map();
    this.clock = null; //   the countdown everyone can see: { goAt, endsAt, stop }
    this.clips = new Map(); // voice hints
    this.usedThings = new Set();
    this.lastActive = now();
  }

  // -------------------------------------------------------------- people

  /** Everyone still in the game, whether or not their phone is awake. */
  present() {
    return [...this.players.values()].filter((p) => !p.gone);
  }

  online() {
    return this.present().filter((p) => p.online);
  }

  /** The host, or whoever has been here longest while the host is away. */
  host() {
    const host = this.players.get(this.hostId);
    return host && !host.gone && host.online ? host : this.online()[0] ?? null;
  }

  join(rawName) {
    const name = tidy(rawName, RULES.nameLength) || refuse('Type your name first.');
    if (this.present().length >= RULES.maxPlayers) refuse('This game is full.');

    const taken = new Set(this.present().map((p) => p.name.toLowerCase()));
    let unique = name;
    for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name} ${n}`;

    const inUse = new Set(this.present().map((p) => p.colour));
    let colour = this.seats % COLOURS;
    for (let tries = 0; inUse.has(colour) && tries < COLOURS; tries++) colour = (colour + 1) % COLOURS;

    const player = {
      id: `p${++this.seats}`,
      token: randomBytes(18).toString('base64url'),
      name: unique,
      colour,
      online: true,
      gone: false,
      lastSeen: this.now(),
    };
    this.players.set(player.id, player);
    if (!this.present().some((p) => p.id === this.hostId)) this.hostId = player.id;
    this.changed([{ type: 'join', by: player.id }]);
    return player;
  }

  byToken(token) {
    return this.present().find((p) => p.token === token) ?? null;
  }

  setOnline(player, online) {
    if (player.gone || player.online === online) return;
    player.online = online;
    player.lastSeen = this.now();
    this.changed();
  }

  remove(player) {
    if (player.gone) return;
    player.gone = true;
    player.online = false;
    if (this.hostId === player.id) this.hostId = (this.online()[0] ?? this.present()[0])?.id ?? null;
    this.leaveRound(player);
    this.changed([{ type: 'leave', by: player.id }]);
  }

  leaveRound({ id }) {
    const { round } = this;
    if (!round || !this.isRunning() || !round.order.includes(id)) return;
    const turnBy = round.order[round.at];
    const place = round.order.indexOf(id);
    round.order.splice(place, 1);
    if (round.ducklingId === id) return this.endRound('left');
    if (round.order.length < RULES.minPlayers) return this.endRound('short');

    if (this.phase === 'deal') this.checkReady();
    else if (this.phase === 'hints') {
      if (place < round.at) round.at--;
      else if (turnBy === id) this.beginTurn(RULES.readPause); // whoever was next now has their place
    } else if (this.phase === 'vote') {
      const { vote } = round;
      vote.ballots.delete(id);
      for (const [voter, choice] of vote.ballots) if (choice === id) vote.ballots.delete(voter);
      if (vote.among) vote.among = vote.among.filter((other) => other !== id);
      if (vote.among && vote.among.length < 2) vote.among = null;
      this.checkVotes();
    }
    return undefined;
  }

  /** Clears out people who never came back. Returns true when the room itself can go. */
  sweep() {
    const now = this.now();
    for (const player of this.present()) {
      if (!player.online && now - player.lastSeen > AWAY_TOO_LONG && this.online().length) this.remove(player);
    }
    if (this.online().length) this.lastActive = now;
    return now - this.lastActive > EMPTY_TOO_LONG;
  }

  close() {
    this.stopClock();
  }

  // -------------------------------------------------------------- actions

  /** Runs one player's action. Throws Refused when the rules say no. */
  act(player, type, data = {}) {
    if (!Object.hasOwn(ACTIONS, type)) refuse('That isn’t something you can do here.');
    if (player.gone) refuse('You’ve left this game.');
    return ACTIONS[type].call(this, player, data ?? {}) ?? {};
  }

  changed(effects = []) {
    this.notify(effects);
  }

  asHost(player) {
    if (this.host()?.id !== player.id) refuse('Only the host can do that.');
  }

  /** The round, if it's at this point and this player is in it. */
  during(phase, player) {
    if (this.phase !== phase) refuse('Too late, the game has moved on.');
    if (!this.round.order.includes(player.id)) refuse('You’re watching this round. You’re in from the next one.');
    return this.round;
  }

  isRunning() {
    return ['deal', 'hints', 'vote', 'guess'].includes(this.phase);
  }

  // -------------------------------------------------------------- the clock

  /** Starts a countdown everyone can see, after an optional pause. */
  startClock(ms, run, pause = 0) {
    this.stopClock();
    const goAt = this.now() + pause;
    this.clock = { goAt, endsAt: goAt + ms, stop: this.later(pause + ms, run) };
  }

  stopClock() {
    this.clock?.stop();
    this.clock = null;
  }

  /**
   * Time is up for someone who is typing or recording. What's in their box counts, but
   * their last letters take a moment to arrive, and a recording takes a little longer.
   */
  lapse(settle) {
    const { draft } = this.round;
    const late = this.now() - this.clock.endsAt;
    const patience = draft.busy ? RULES.uploadGrace : draft.last ? 0 : RULES.lagGrace;
    if (late >= patience) settle();
    else this.clock.stop = this.later(patience - late, () => this.lapse(settle));
  }

  // -------------------------------------------------------------- a round

  /** Counts everyone who has joined. A locked phone doesn't hold up the others. */
  requireEnoughPlayers() {
    const short = RULES.minPlayers - this.present().length;
    if (short > 0) refuse(`You need ${short} more ${short === 1 ? 'player' : 'players'}.`);
  }

  pick(list) {
    return list[Math.floor(this.random() * list.length)];
  }

  /** Any category that's switched on, then anything in it that hasn't come up yet. */
  drawThing() {
    const on = categories.filter((c) => this.settings.categories.includes(c.id));
    const fresh = (c) => c.things.filter((thing) => !this.usedThings.has(`${c.id}/${thing.name}`));
    let left = on.filter((c) => fresh(c).length);
    if (!left.length) {
      this.usedThings.clear();
      left = on;
    }
    const category = this.pick(left);
    const thing = this.pick(fresh(category));
    this.usedThings.add(`${category.id}/${thing.name}`);
    return { category, thing };
  }

  beginRound() {
    this.played++;
    this.clips.clear();
    const { category, thing } = this.drawThing();
    const seats = this.present().map((p) => p.id);
    // Whoever starts is picked at random, and it goes clockwise from there.
    const first = Math.floor(this.random() * seats.length);
    this.round = {
      number: this.played,
      laps: this.settings.laps,
      category,
      thing,
      order: [...seats.slice(first), ...seats.slice(0, first)],
      ducklingId: this.pick(seats),
      showCategory: this.settings.showCategory,
      ready: new Set(),
      lap: 1,
      at: 0, //     whose turn it is, as a place in order
      turns: 0, //  goes up every turn, so a late message can't land in the wrong one
      draft: { text: '', busy: false, last: false },
      hints: [],
      vote: null,
      chat: [],
      nextId: 1,
      result: null,
    };
    this.phase = 'deal';
    this.startClock(RULES.dealTime, () => this.beginHints());
    this.changed([{ type: 'deal' }]);
  }

  checkReady() {
    const { round } = this;
    if (round.order.every((id) => round.ready.has(id))) this.beginHints();
  }

  beginHints() {
    this.phase = 'hints';
    this.beginTurn(RULES.firstPause);
    this.changed([{ type: 'first', by: this.round.order[0] }]);
  }

  /** Starts the turn at round.at, or whatever comes after the last one. */
  beginTurn(pause) {
    const { round } = this;
    if (round.at >= round.order.length) {
      round.at = 0;
      round.lap++;
    }
    if (round.lap > round.laps) {
      this.beginVote(pause);
      return;
    }
    round.turns++;
    round.draft = { text: '', busy: false, last: false };
    this.startClock(this.settings.turn * 1000, () => this.lapse(() => this.settleTurn()), pause);
  }

  settleTurn() {
    const { round } = this;
    const by = round.order[round.at];
    const text = tidy(round.draft.text, RULES.hintLength);
    this.postHint(by, { text: this.saysTheThing(by, text) ? '' : text });
  }

  /** Only the flock are stopped: refusing the Ugly Duckling would tell them they'd got it. */
  saysTheThing(id, text) {
    return id !== this.round.ducklingId && mentions(text, this.round.thing);
  }

  postHint(by, { text = '', voice = null }) {
    const { round } = this;
    const missed = !text && !voice;
    const hint = { id: round.nextId++, by, lap: round.lap, text, voice, missed };
    round.hints.push(hint);
    round.at++;
    this.beginTurn(voice ? Math.max(RULES.readPause, voice.seconds * 1000 + 900) : RULES.readPause);
    this.changed([{ type: 'hint', by, id: hint.id, missed }, { type: this.phase === 'vote' ? 'vote' : 'turn' }]);
  }

  // -------------------------------------------------------------- the vote

  beginVote(pause = 0, among = null) {
    this.phase = 'vote';
    this.round.vote = { among, ballots: new Map() };
    this.startClock(among ? RULES.runoffTime : this.settings.vote * 1000, () => {
      this.closeVote();
    }, pause);
  }

  checkVotes() {
    const { round } = this;
    if (round.order.every((id) => round.vote.ballots.has(id))) this.closeVote();
  }

  closeVote() {
    const { round } = this;
    const { ballots, among } = round.vote;
    const count = new Map();
    for (const choice of ballots.values()) count.set(choice, (count.get(choice) ?? 0) + 1);
    const most = Math.max(0, ...count.values());
    const top = [...count].filter(([, n]) => n === most).map(([id]) => id);

    if (top.length > 1 && !among) {
      this.beginVote(0, top);
      this.changed([{ type: 'runoff' }]);
      return;
    }
    const pickedId = top.length === 1 ? top[0] : null;
    round.tally = { ballots: [...ballots].map(([by, choice]) => ({ by, for: choice })), pickedId };
    if (pickedId !== round.ducklingId) {
      this.endRound('escaped');
      this.changed([{ type: 'escaped', picked: pickedId }]);
      return;
    }
    this.phase = 'guess';
    round.turns++;
    round.draft = { text: '', busy: false, last: false };
    this.startClock(RULES.guessTime, () => this.lapse(() => this.settleGuess(round.draft.text)), RULES.unmaskPause);
    this.changed([{ type: 'caught', picked: pickedId }]);
  }

  settleGuess(raw) {
    const guess = tidy(raw, RULES.hintLength);
    const right = matches(guess, this.round.thing, this.round.category.things);
    this.endRound(right ? 'guessed' : 'missed', guess);
    this.changed([{ type: 'guess', right }]);
  }

  // -------------------------------------------------------------- the end of a round

  endRound(how, guess = '') {
    this.stopClock();
    this.phase = 'over';
    this.round.result = { how, guess, points: [], allowed: new Set() }; // escaped, guessed, missed, left or short
    this.addPoints();
  }

  scoreOf(id) {
    if (!this.scores.has(id)) this.scores.set(id, { total: 0, escapes: 0, guesses: 0, spots: 0 });
    return this.scores.get(id);
  }

  addPoints() {
    const { round } = this;
    const { how } = round.result;
    if (how === 'left' || how === 'short') return;
    const { ducklingId } = round;
    const spotted = new Set(round.tally.ballots.filter((b) => b.for === ducklingId && b.by !== ducklingId).map((b) => b.by));
    const points = [];
    for (const id of round.order) {
      const score = this.scoreOf(id);
      let gained = 0;
      if (id === ducklingId) {
        gained = how === 'escaped' ? POINTS.escaped : how === 'guessed' ? POINTS.guessed : 0;
        if (how === 'escaped') score.escapes++;
        if (how === 'guessed') score.guesses++;
      } else {
        if (how === 'missed') gained += POINTS.flockWins;
        if (spotted.has(id)) {
          gained += POINTS.goodVote;
          score.spots++;
        }
      }
      score.total += gained;
      if (gained) points.push({ id, points: gained });
    }
    round.result.points = points;
  }

  /** Takes the points back again, when the flock decide a wrong guess was right after all. */
  undoPoints() {
    const { round } = this;
    for (const { id, points } of round.result.points) this.scoreOf(id).total -= points;
    for (const { by, for: choice } of round.tally.ballots) {
      if (by !== round.ducklingId && choice === round.ducklingId && round.order.includes(by)) this.scoreOf(by).spots--;
    }
  }

  allowNeeded() {
    const { round } = this;
    const flock = this.online().filter((p) => p.id !== round.ducklingId && round.order.includes(p.id));
    return Math.floor(flock.length / 2) + 1;
  }

  // -------------------------------------------------------------- what each player may see

  viewFor(player) {
    const now = this.now();
    return {
      code: this.code,
      phase: this.phase,
      you: player.id,
      host: this.host()?.id ?? null,
      settings: this.settings,
      choices: Object.fromEntries(Object.entries(SETTINGS).map(([key, [list]]) => [key, list])),
      categories: categories.map(({ id, name }) => ({ id, name })),
      minPlayers: RULES.minPlayers,
      players: [...this.players.values()].map(({ id, name, colour, online, gone }) => ({ id, name, colour, online, gone })),
      scores: this.phase === 'lobby' ? null : this.standings(),
      clock: this.clock && {
        toGo: Math.max(0, this.clock.goAt - now), //  ms until it starts
        left: Math.max(0, this.clock.endsAt - now), // ms until it ends
        total: this.clock.endsAt - this.clock.goAt,
      },
      round: this.round && this.phase !== 'lobby' ? this.roundFor(player) : null,
    };
  }

  standings() {
    const list = this.present().map(({ id }) => ({ id, ...this.scoreOf(id) }));
    list.sort((a, b) => b.total - a.total);
    for (const score of list) score.rank = 1 + list.filter((other) => other.total > score.total).length; // ties share a rank
    return list;
  }

  roundFor(player) {
    const { round, phase } = this;
    const over = phase === 'over' || phase === 'final';
    const role = player.id === round.ducklingId ? 'duckling' : round.order.includes(player.id) ? 'duck' : 'watching';
    const seesCategory = over || round.showCategory || role === 'duck';
    const { vote, tally, result } = round;
    return {
      number: round.number,
      rounds: this.settings.rounds,
      role,
      category: seesCategory ? round.category.name : null,
      thing: over || role === 'duck' ? round.thing.name : null,
      order: round.order,
      ready: [...round.ready],
      lap: Math.min(round.lap, round.laps),
      laps: round.laps,
      turn: phase === 'hints' ? round.order[round.at] : null,
      turns: round.turns,
      hints: round.hints,
      chat: round.chat,
      vote: phase === 'vote' ? { among: vote.among, voted: [...vote.ballots.keys()], yours: vote.ballots.get(player.id) ?? null } : null,
      tally: phase === 'guess' || over ? tally ?? null : null,
      duckling: phase === 'guess' || over ? round.ducklingId : null,
      result: over ? { ...result, allowed: [...result.allowed], allowNeeded: this.allowNeeded() } : null,
    };
  }
}

// ---------------------------------------------------------------- what players can do

const ACTIONS = {
  // Lobby

  set(player, { key, value }) {
    this.asHost(player);
    if (this.phase !== 'lobby') refuse('Settings can be changed between games.');
    if (key === 'categories') {
      const known = Array.isArray(value) ? categories.map((c) => c.id).filter((id) => value.includes(id)) : [];
      if (!known.length) refuse('Leave at least one category on.');
      this.settings.categories = known;
    } else {
      if (!Object.hasOwn(SETTINGS, key) || !SETTINGS[key][0].includes(value)) refuse('Pick one of the choices.');
      this.settings[key] = value;
    }
    this.changed();
  },

  start(player) {
    this.asHost(player);
    if (this.phase !== 'lobby') refuse('The game has already started.');
    this.requireEnoughPlayers();
    this.played = 0;
    this.scores.clear();
    this.beginRound();
  },

  // Looking at your card

  ready(player) {
    const round = this.during('deal', player);
    round.ready.add(player.id);
    this.checkReady();
    if (this.phase === 'deal') this.changed();
  },

  // Hints

  hint(player, { text, voice }) {
    const round = this.during('hints', player);
    if (round.order[round.at] !== player.id) refuse('It isn’t your turn.');
    if (this.now() < this.clock.goAt - 300) refuse('Hang on, your turn is about to start.');
    const words = tidy(text, RULES.hintLength);
    const clip = voice && this.clips.get(voice.id);
    if (voice && clip?.by !== player.id) refuse('That recording didn’t upload. Try recording it again.');
    if (!words && !clip) refuse('Type a hint or record one first.');
    if (!clip && this.saysTheThing(player.id, words)) refuse('That gives it away! Leave the thing itself out of your hint.');
    this.postHint(player.id, clip ? { voice: { id: voice.id, seconds: clip.seconds, bars: clip.bars } } : { text: words });
  },

  /**
   * What's in someone's box so far, in case time runs out. Nobody else hears about it.
   *   busy   they're recording, or a recording is on its way
   *   last   the clock has just hit zero on their screen
   */
  draft(player, { n, text, busy, last }) {
    const { round } = this;
    if (!round || round.turns !== n) return;
    const theirs = this.phase === 'hints' ? round.order[round.at] : this.phase === 'guess' ? round.ducklingId : null;
    if (theirs !== player.id) return;
    round.draft = { text: String(text ?? '').slice(0, RULES.hintLength), busy: Boolean(busy) && this.phase === 'hints', last: Boolean(last) };
    if (this.now() < this.clock.endsAt) return;
    this.clock.stop();
    this.lapse(() => (this.phase === 'hints' ? this.settleTurn() : this.settleGuess(round.draft.text)));
  },

  /** The host can move things along when someone has wandered off. */
  skip(player) {
    this.asHost(player);
    if (this.phase === 'deal') {
      this.beginHints();
    } else if (this.phase === 'hints') {
      this.postHint(this.round.order[this.round.at], {});
    } else if (this.phase === 'vote') {
      this.closeVote();
    } else {
      refuse('There’s nothing to skip right now.');
    }
  },

  // Voting

  vote(player, { id }) {
    const { vote, order } = this.during('vote', player);
    if (id === player.id) refuse('You can’t vote for yourself.');
    if (!order.includes(id)) refuse('Pick someone who’s in this round.');
    if (vote.among && !vote.among.includes(id)) refuse('It’s between the ones who tied.');
    vote.ballots.set(player.id, id);
    this.checkVotes();
    if (this.phase === 'vote' && this.round.vote === vote) this.changed([{ type: 'ballot' }]);
  },

  say(player, { text }) {
    const round = this.during('vote', player);
    const words = tidy(text, RULES.chatLength) || refuse('Type something first.');
    round.chat.push({ id: round.nextId++, by: player.id, text: words });
    if (round.chat.length > RULES.chatKept) round.chat.shift();
    this.changed([{ type: 'say', by: player.id }]);
  },

  // The last guess

  guess(player, { text }) {
    const round = this.during('guess', player);
    if (player.id !== round.ducklingId) refuse('Only the Ugly Duckling gets to guess.');
    if (this.now() < this.clock.goAt - 300) refuse('Hang on a moment.');
    if (!tidy(text, RULES.hintLength)) refuse('Type your guess first.');
    this.settleGuess(text);
  },

  /** "Metro" for "Subway": the flock can decide a wrong guess was close enough. */
  allow(player, { on = true }) {
    const { round } = this;
    if (this.phase !== 'over' || round.result.how !== 'missed' || !round.result.guess) refuse('There’s nothing to overrule.');
    if (player.id === round.ducklingId || !round.order.includes(player.id)) refuse('That’s up to the others.');
    const { allowed } = round.result;
    if (on) allowed.add(player.id);
    else allowed.delete(player.id);
    if ([...allowed].filter((id) => this.players.get(id).online).length < this.allowNeeded()) {
      this.changed();
      return;
    }
    this.undoPoints();
    round.result.how = 'guessed';
    this.addPoints();
    this.changed([{ type: 'allowed' }]);
  },

  // Between rounds

  next(player) {
    this.asHost(player);
    if (this.phase !== 'over') refuse('Finish this round first.');
    if (this.played >= this.settings.rounds) {
      this.phase = 'final';
      this.changed([{ type: 'final' }]);
      return;
    }
    this.requireEnoughPlayers();
    this.beginRound();
  },

  finish(player) {
    this.asHost(player);
    if (this.phase !== 'over') refuse('You can end the game between rounds.');
    this.phase = 'final';
    this.changed([{ type: 'final' }]);
  },

  playAgain(player) {
    this.asHost(player);
    if (this.phase !== 'final') refuse('Finish this game first.');
    this.phase = 'lobby';
    this.round = null;
    this.changed();
  },

  kick(player, { id }) {
    this.asHost(player);
    const target = this.players.get(id);
    if (!target || target.gone) return;
    if (target.id === player.id) refuse('Use “Leave the game” to go yourself.');
    this.remove(target);
  },

  leave(player) {
    this.remove(player);
  },
};

/** One line of ordinary text, no control characters, cut to length. */
function tidy(raw, limit) {
  const line = String(raw ?? '').replace(/[\p{Cc}\s\u202A-\u202E\u2066-\u2069]+/gu, ' ').trim();
  return [...line].slice(0, limit).join('').trim();
}
