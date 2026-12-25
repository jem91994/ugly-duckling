// A round: looking at your card, then the pond with everyone's ducks on it, the list of
// hints (which turns into the ballot), and the dock you type in.

import { html, useEffect, useLayoutEffect, useRef, useState } from './vendor/preact-htm.js';
import { ask, hint as tell, mySeat } from './net.js';
import { isMuted, play } from './sound.js';
import { MAX_SECONDS, record, upload, whyNoRecording } from './voice.js';
import { Bird, Clip, Duck, Icon, clockface, names, plural, useAction, useClock, useTable, voiceUrl } from './parts.js';

// ---------------------------------------------------------------- your card

export function Deal({ openMenu }) {
  const table = useTable();
  const { view, me, isHost } = table;
  const { round } = view;
  const [up, setUp] = useState(false);
  const [seen, setSeen] = useState(false);
  const [run, busy] = useAction();
  const left = useClock(view.clock);
  const ready = round.ready.includes(me.id);

  return html`
    <main class="deal">
      <${Top} openMenu=${openMenu} />
      <div class="dealbody">
        ${round.role === 'watching'
          ? html`<h2>You’re watching this round</h2><p>You’ll get a card in the next one.</p>`
          : html`
            <button class=${`card ${up ? 'up' : ''}`} onClick=${() => { setUp(!up); setSeen(true); }} aria-label=${up ? 'Turn your card back over' : 'Look at your card'}>
              ${up ? html`<${CardFace} />` : html`<span class="back"><${Duck} size=${150} outfit=${0} /><b>Tap to look</b><small>Don’t let anyone see</small></span>`}
            </button>
            ${ready
              ? html`<p class="waiting">Waiting for ${names(round.order.filter((id) => !round.ready.includes(id)), table)}</p>`
              : html`<button class="big" disabled=${busy || !seen} onClick=${() => { setUp(false); run(() => ask('ready')); }}>Got it</button>`}`}
        <p class="soft">${left !== null && `Starting in ${left}`}${isHost && html` <button class="link" onClick=${() => run(() => ask('skip'))}>Start now</button>`}</p>
      </div>
    </main>`;
}

function CardFace() {
  const { view: { round } } = useTable();
  if (round.role === 'duckling') {
    return html`<span class="front"><${Duck} size=${128} ugly /><b>You’re the Ugly Duckling</b><small>${round.category ? html`The category is <strong>${round.category}</strong>. ` : ''}Work out what the thing is, and don’t get caught.</small></span>`;
  }
  return html`<span class="front"><small>${round.category}</small><b class="thing">${round.thing}</b><small>One of the others doesn’t know this.</small></span>`;
}

function Top({ openMenu, children }) {
  const { view: { round, phase } } = useTable();
  return html`
    <header class="topbar">
      <span><b>Round ${round.number} of ${round.rounds}</b>${phase !== 'deal' && html`<small>${round.category ?? 'Category hidden'}</small>`}</span>
      ${children}
      <button class="plain" onClick=${openMenu} aria-label="Menu"><${Icon} name="menu" /></button>
    </header>`;
}

/** Shows your card for a few seconds, then hides it again. */
function Peek() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return undefined;
    const timer = setTimeout(() => setOpen(false), 5000);
    return () => clearTimeout(timer);
  }, [open]);
  return html`
    <button class="small peek" aria-expanded=${open} onClick=${() => setOpen(!open)}><${Icon} name="card" size=${20} />${open ? 'Hide' : 'My card'}</button>
    ${open && html`<button class="card up floating" onClick=${() => setOpen(false)} aria-label="Hide your card"><${CardFace} /></button>`}`;
}

// ---------------------------------------------------------------- the round

export function Round({ show, openMenu }) {
  const table = useTable();
  const { view, me } = table;
  const { round, phase } = view;
  const playing = round.role !== 'watching';
  let dock;
  if (show) dock = null;
  else if (phase === 'over') dock = html`<${OverDock} />`;
  else if (!playing) dock = html`<div class="dock"><p class="waiting">You’re watching. You’re in from the next round.</p></div>`;
  else if (phase === 'hints') {
    const turnsLeft = round.hints.filter((h) => h.by === me.id).length < round.laps;
    dock = turnsLeft ? html`<${HintDock} key="hint" />` : html`<div class="dock"><p class="waiting">You’ve given all your hints. The vote is next.</p></div>`;
  } else if (phase === 'vote') dock = html`<${ChatDock} key="chat" />`;
  else if (phase === 'guess') dock = round.role === 'duckling' ? html`<${GuessDock} />` : html`<div class="dock"><p class="waiting">${names([round.duckling], table, { capital: true })} gets one guess at the thing</p></div>`;

  return html`
    <main class=${`round ${phase === 'vote' || phase === 'over' ? 'listing' : ''}`}>
      <${Top} openMenu=${openMenu}>${playing && phase !== 'over' && html`<${Peek} />`}</${Top}>
      <${Pond} show=${show} />
      <${Hints} show=${show} />
      <div class="docks">${dock}</div>
    </main>`;
}

// ---------------------------------------------------------------- the pond

function Pond({ show }) {
  const table = useTable();
  const { view, me } = table;
  const { round, phase } = view;
  // You're at the bottom, and everyone else sits clockwise from you, as they take their turns.
  const from = Math.max(0, round.order.indexOf(me.id));
  const seats = [...round.order.slice(from), ...round.order.slice(0, from)];
  const size = seats.length <= 6 ? 70 : seats.length <= 10 ? 56 : 44;
  const lit = show?.picked ?? (show?.type === 'guess' ? round.duckling : round.turn);
  const unmasked = !show && (phase === 'guess' || phase === 'over') ? round.duckling : show?.type === 'guess' ? round.duckling : null;

  return html`
    <section class=${`pond ${seats.length > 8 ? 'many' : ''}`} aria-live="polite">
      <div class="water"></div>
      ${seats.map((id, i) => {
        const angle = Math.PI / 2 + (i * 2 * Math.PI) / seats.length;
        const x = Math.cos(angle);
        return html`
          <div key=${id} class=${`seat ${id === lit ? 'lit' : ''} ${round.vote?.voted.includes(id) ? 'voted' : ''}`} style=${`--x:${x.toFixed(3)};--y:${Math.sin(angle).toFixed(3)}`}>
            <${Bird} id=${id} size=${size} left=${x > 0.05} ugly=${id === unmasked} />
            <span>${id === me.id ? 'You' : table.who(id).name}</span>
            ${round.vote?.voted.includes(id) && html`<i><${Icon} name="check" size=${14} /></i>`}
          </div>`;
      })}
      <div class="middle">
        ${show ? html`<${Drama} key=${show.key} show=${show} />`
          : phase === 'hints' ? html`<${TurnMiddle} />`
          : phase === 'vote' ? html`<${VoteMiddle} />`
          : phase === 'guess' ? html`<${GuessMiddle} />`
          : html`<${OverMiddle} />`}
      </div>
    </section>`;
}

const tick = (seconds) => { if (seconds > 0 && seconds <= 5) play('tick', seconds); };

function TurnMiddle() {
  const table = useTable();
  const { view, me } = table;
  const { round } = view;
  const left = useClock(view.clock, tick);
  const name = names([round.turn], table, { capital: true });
  const last = round.hints.at(-1);
  if (left === null) {
    if (!last) return html`<h2>${round.turn === me.id ? 'You go first' : `${name} goes first`}</h2><p>Then clockwise</p>`;
    return html`<${Said} key=${last.id} hint=${last} auto />`;
  }
  return html`<h2>${round.turn === me.id ? 'Your turn' : `${name}’s turn`}</h2><p class=${`count ${left <= 5 ? 'low' : ''}`}>${left}</p>`;
}

function Said({ hint, auto = false }) {
  const table = useTable();
  const { me } = table;
  return html`
    <div class="saidhint">
      <p>${names([hint.by], table, { capital: true })}</p>
      ${hint.missed
        ? html`<h2>No hint</h2>`
        : hint.voice
          ? html`<${Clip} url=${voiceUrl(table, hint)} auto=${auto && hint.by !== me.id && !isMuted()} ...${hint.voice} />`
          : html`<h2 class=${hint.text.length > 60 ? 'long' : hint.text.length > 24 ? 'medium' : ''}>${hint.text}</h2>`}
    </div>`;
}

function VoteMiddle() {
  const { view } = useTable();
  const { round } = view;
  const left = useClock(view.clock, tick);
  const last = round.hints.at(-1);
  if (left === null && last) return html`<${Said} key=${last.id} hint=${last} auto />`;
  return html`
    <h2>${round.vote.among ? 'It’s a tie! Vote again' : 'Who’s the Ugly Duckling?'}</h2>
    <p class=${`count ${left <= 5 ? 'low' : ''}`}>${left > 59 ? clockface(left) : left}</p>
    <p>${round.vote.voted.length} of ${round.order.length} voted</p>`;
}

function GuessMiddle() {
  const table = useTable();
  const { view, me } = table;
  const left = useClock(view.clock, tick);
  const mine = view.round.duckling === me.id;
  return html`<h2>${mine ? 'Caught! What’s the thing?' : `${table.who(view.round.duckling).name} is guessing`}</h2><p class=${`count ${left !== null && left <= 5 ? 'low' : ''}`}>${left ?? ''}</p>`;
}

/** The moments worth holding everyone's breath for. */
function Drama({ show }) {
  const table = useTable();
  const { view, me, who } = table;
  if (show.type === 'guess') {
    const { guess } = view.round.result;
    return html`<p>${names([view.round.duckling], table, { capital: true })} said</p><h2>${guess || 'Nothing at all'}</h2><p class="late">${show.right ? 'That’s it!' : 'Not it.'}</p>`;
  }
  if (!show.picked) return html`<h2>Nobody was picked</h2><p class="late">The Ugly Duckling gets away</p>`;
  const name = show.picked === me.id ? 'you' : who(show.picked).name;
  return html`<p>The vote lands on</p><h2>${name}</h2><p class="late">${show.type === 'caught' ? 'It’s the Ugly Duckling!' : 'An innocent duck!'}</p>`;
}

function OverMiddle() {
  const table = useTable();
  const { view, me } = table;
  const { round } = view;
  const { how, guess } = round.result;
  const mine = round.duckling === me.id;
  const name = table.who(round.duckling).name;
  const lines = {
    escaped: mine ? 'You got away with it' : `${name} got away with it`,
    guessed: mine ? 'Caught, but you knew it' : `${name} was caught, but knew it`,
    missed: mine ? 'Caught!' : `You caught ${name}`,
    left: `${name} was the Ugly Duckling, and left`,
    short: 'Not enough players to go on',
  };
  return html`
    <p>The thing was</p>
    <h2 class="thing">${round.thing}</h2>
    <p><strong>${lines[how]}</strong></p>
    ${guess && html`<p class="soft">Guessed “${guess}”</p>`}`;
}

// ---------------------------------------------------------------- hints, ballot and result, one row per duck

function Hints({ show }) {
  const table = useTable();
  const { view, me } = table;
  const { round, phase } = view;
  const [run] = useAction();
  const over = phase === 'over' && !show;
  const gained = new Map(round.result?.points.map((p) => [p.id, p.points]));
  const total = new Map(view.scores.map((s) => [s.id, s.total]));

  return html`
    <section class="hints" aria-label="Hints">
      ${phase === 'vote' && round.role !== 'watching' && html`<p class="ask">${round.vote.yours ? 'You can still change your vote.' : 'Tap who you think it is.'}</p>`}
      <ul>
        ${round.order.map((id) => {
          const mine = id === me.id;
          const hints = round.hints.filter((h) => h.by === id);
          const canVote = phase === 'vote' && !mine && round.role !== 'watching' && (!round.vote.among || round.vote.among.includes(id));
          const chosen = round.vote?.yours === id;
          const voters = !show && round.tally ? round.tally.ballots.filter((b) => b.for === id).map((b) => b.by) : [];
          const unmasked = (!show || show.type === 'guess') && round.duckling === id;
          return html`
            <li key=${id} class=${`${round.turn === id ? 'now' : ''} ${chosen ? 'chosen' : ''} ${unmasked ? 'unmasked' : ''} ${phase === 'vote' && !canVote ? 'out' : ''}`}>
              <${Bird} id=${id} size=${40} ugly=${unmasked} />
              <div>
                <b>${table.who(id).name}${mine ? ' (you)' : ''}${unmasked ? ', the Ugly Duckling' : ''}</b>
                ${hints.length === 0 && phase === 'hints' && html`<span class="soft">${round.turn === id ? 'Thinking…' : 'No hint yet'}</span>`}
                ${hints.map((h) => (h.missed ? html`<span class="soft" key=${h.id}>Ran out of time</span>` : h.voice ? html`<${Clip} key=${h.id} url=${voiceUrl(table, h)} ...${h.voice} />` : html`<span key=${h.id}>${h.text}</span>`))}
                ${voters.length > 0 && html`<small>${plural(voters.length, 'vote')}: ${names(voters, table)}</small>`}
              </div>
              ${canVote && html`<button class="pill" aria-pressed=${chosen} aria-label=${`Vote for ${table.who(id).name}`} onClick=${() => run(() => ask('vote', { id }))}>${chosen ? 'Your vote' : 'Vote'}</button>`}
              ${over && html`<span class="score">${gained.has(id) && html`<em>+${gained.get(id)}</em>`}<b>${total.get(id) ?? 0}</b></span>`}
            </li>`;
        })}
      </ul>
    </section>`;
}

// ---------------------------------------------------------------- docks

const GAP = 150; // ms between updates, so fast typing doesn't flood the server

/**
 * Keeps the server up to date with what's in the box while it's your go, and says when
 * the clock hits zero here, so the last word counts however slow the connection is.
 */
function useDraft({ on, n, clock, text, busy, onZero }) {
  const now = useRef({});
  now.current = { text, busy, onZero };
  const send = (last = false) => tell('draft', { n, text: now.current.text, busy: now.current.busy, last });
  useEffect(() => {
    if (!on) return undefined;
    const timer = setTimeout(send, GAP);
    return () => clearTimeout(timer);
  }, [on, n, text, busy]);
  useEffect(() => {
    if (!on || !clock) return undefined;
    const timer = setTimeout(() => {
      send(true);
      now.current.onZero?.();
    }, clock.endsAt - performance.now());
    return () => clearTimeout(timer);
  }, [on, n, clock?.key]);
}

/** You can get a hint ready while you wait. It can only be sent when it's your turn. */
function HintDock() {
  const { view, me, toast } = useTable();
  const { round, clock } = view;
  const mine = round.turn === me.id;
  const started = useClock(clock) !== null;
  const [text, setText] = useState('');
  const [clip, setClip] = useState(null);
  const [tape, setTape] = useState(null); // { level, seconds } while recording
  const [problem, setProblem] = useState('');
  const [sending, setSending] = useState(false);
  const recorder = useRef(null);
  const attempt = useRef(0); // goes up when a recording starts or is called off
  const box = useRef(null);

  useDraft({ on: mine, n: round.turns, clock, text, busy: Boolean(tape || clip), onZero: async () => {
    // Time's up mid-recording: send what there is.
    const recorded = recorder.current ? await stopTape() : clip;
    if (recorded) send(recorded);
    else if (tape) dropTape();
  } });
  useEffect(() => { if (mine && matchMedia('(pointer: fine)').matches && document.hasFocus()) box.current?.focus({ preventScroll: true }); }, [mine]);
  useEffect(() => () => {
    attempt.current++;
    recorder.current?.cancel();
  }, []);

  async function send(voiceClip = clip) {
    if (sending || (!text.trim() && !voiceClip)) return;
    setSending(true);
    setProblem('');
    try {
      await ask('hint', voiceClip ? { voice: { id: await upload(voiceClip, mySeat()) } } : { text });
      setText('');
      setClip(null);
    } catch (error) {
      setProblem(error.message);
    }
    setSending(false);
  }

  async function startTape() {
    const why = whyNoRecording();
    if (why) return toast(why);
    const go = ++attempt.current;
    setProblem('');
    setTape({ waiting: true });
    try {
      const begun = await record({ onLevel: (level, seconds) => go === attempt.current && setTape({ level, seconds }), onLimit: stopTape });
      if (go !== attempt.current) begun.cancel(); // called off while the browser was still asking
      else recorder.current = begun;
    } catch (error) {
      if (go !== attempt.current) return undefined;
      setTape(null);
      toast(error.message);
    }
    return undefined;
  }

  async function stopTape() {
    const running = recorder.current;
    if (!running) return null;
    recorder.current = null;
    attempt.current++;
    let made = null;
    try {
      made = await running.finish();
      setClip(made);
    } catch (error) {
      toast(error.message);
    }
    setTape(null);
    return made;
  }

  function dropTape() {
    attempt.current++;
    recorder.current?.cancel();
    recorder.current = null;
    setTape(null);
  }

  const canSend = mine && started && !sending;
  let row;
  if (tape) {
    row = html`
      <button type="button" class="tool" onClick=${dropTape} aria-label="Cancel recording"><${Icon} name="close" /></button>
      <div class="tape">${tape.waiting ? 'Waiting for the microphone…' : html`<i style=${`--level:${tape.level}`}></i><span>${clockface(tape.seconds)}</span><b style=${`--done:${tape.seconds / MAX_SECONDS}`}></b>`}</div>
      <button type="button" class="tool go" disabled=${tape.waiting} onClick=${stopTape} aria-label="Stop recording"><${Icon} name="stop" /></button>`;
  } else if (clip) {
    row = html`
      <button type="button" class="tool" onClick=${() => setClip(null)} aria-label="Delete recording"><${Icon} name="close" /></button>
      <${Clip} url=${clip.url} seconds=${clip.seconds} bars=${clip.bars} />
      <button class="tool go" disabled=${!canSend} aria-label="Send hint"><${Icon} name="send" /></button>`;
  } else {
    row = html`
      <button type="button" class="tool" onClick=${startTape} aria-label="Record a voice hint"><${Icon} name="mic" /></button>
      <input id="hint" ref=${box} value=${text} maxlength="120" autocomplete="off" enterkeyhint="send" aria-label="Your hint" placeholder=${mine ? 'Your hint' : 'Get your hint ready'}
        onInput=${(e) => { setText(e.target.value); setProblem(''); }} />
      <button class="tool go" disabled=${!canSend || !text.trim()} aria-label="Send hint"><${Icon} name="send" /></button>`;
  }
  return html`
    <form class=${`dock ${mine ? 'mine' : ''}`} onSubmit=${(e) => { e.preventDefault(); if (canSend) send(); }}>
      ${problem && html`<p class="problem" role="alert">${problem}</p>`}
      <div class="row">${row}</div>
    </form>`;
}

function GuessDock() {
  const { view } = useTable();
  const { round, clock } = view;
  const [text, setText] = useState('');
  const [run, busy] = useAction();
  const started = useClock(clock) !== null;
  useDraft({ on: true, n: round.turns, clock, text, busy: false });
  return html`
    <form class="dock mine" onSubmit=${(e) => { e.preventDefault(); if (started && text.trim()) run(() => ask('guess', { text })); }}>
      <p class="title">One last chance. Name the thing and you still score.</p>
      <div class="row">
        <input id="guess" value=${text} maxlength="120" autocomplete="off" enterkeyhint="go" aria-label="Your guess" placeholder="Your guess" onInput=${(e) => setText(e.target.value)} />
        <button class="action" disabled=${busy || !started || !text.trim()}>Guess</button>
      </div>
    </form>`;
}

function ChatDock() {
  const table = useTable();
  const { view: { round } } = table;
  const [text, setText] = useState('');
  const [run] = useAction();
  const log = useRef(null);
  useLayoutEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [round.chat.at(-1)?.id]);
  const send = (event) => {
    event.preventDefault();
    const words = text.trim();
    if (!words) return;
    setText('');
    run(async () => {
      try {
        await ask('say', { text: words });
      } catch (error) {
        setText(words);
        throw error;
      }
    });
  };
  return html`
    <form class="dock" onSubmit=${send}>
      ${round.chat.length > 0 && html`<div class="chat" role="log" ref=${log}>${round.chat.map((m) => html`<p key=${m.id}><b>${names([m.by], table, { capital: true })}</b> ${m.text}</p>`)}</div>`}
      <div class="row">
        <input id="chat" value=${text} maxlength="200" autocomplete="off" enterkeyhint="send" aria-label="Message to everyone" placeholder="Type to everyone" onInput=${(e) => setText(e.target.value)} />
        <button class="tool go" disabled=${!text.trim()} aria-label="Send message"><${Icon} name="send" /></button>
      </div>
    </form>`;
}

function OverDock() {
  const { view, me, who, isHost } = useTable();
  const { round } = view;
  const { how, guess, allowed, allowNeeded } = round.result;
  const [run, busy] = useAction();
  const last = round.number >= round.rounds;
  const voted = allowed.includes(me.id);
  return html`
    <div class="dock">
      ${how === 'missed' && guess && round.role === 'duck' && html`
        <p class="overrule">Was “${guess}” close enough? <button class="link" disabled=${busy} onClick=${() => run(() => ask('allow', { on: !voted }))}>${voted ? 'Take that back' : 'Count it'}</button> ${allowed.length > 0 && html`<small>${allowed.length} of ${allowNeeded}</small>`}</p>`}
      ${isHost
        ? html`
          <button class="big" disabled=${busy} onClick=${() => run(() => ask('next'))}>${last ? 'See the final scores' : 'Next round'}</button>
          ${!last && html`<button class="link centre" disabled=${busy} onClick=${() => run(() => ask('finish'))}>End the game here</button>`}`
        : html`<p class="waiting">Waiting for ${who(view.host)?.name ?? 'the host'}</p>`}
    </div>`;
}
