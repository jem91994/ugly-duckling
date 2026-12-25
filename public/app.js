// The page's outer shell: keeps the latest picture of the game from the server,
// and decides which screen, sound and animation go with it.

import { html, render, useEffect, useErrorBoundary, useMemo, useRef, useState } from './vendor/preact-htm.js';
import { ask, codeInAddress, listen, sitDown, standUp, start } from './net.js';
import { buzz, isMuted, play, setMuted } from './sound.js';
import { stopPlaying } from './voice.js';
import { Bird, Icon, Table, plural, useAction, useTable } from './parts.js';
import { Final, Home, Lobby, share } from './screens.js';
import { Deal, Round } from './round.js';
import { Rules } from './rules.js';

// How long each big moment holds the pond, in milliseconds.
const DRAMA = { caught: 4200, escaped: 4200, guess: 2800 };
const REVEAL = 1900; // when the second line of it appears

// /test opens phones with ?as=Ana so they walk straight in.
const AS = new URLSearchParams(location.search).get('as');

function App() {
  const [ready, setReady] = useState(false);
  const [online, setOnline] = useState(false);
  const [view, setView] = useState(null);
  const [show, setShow] = useState(null);
  const [message, setMessage] = useState(null);
  const [menu, setMenu] = useState(false);
  const [site, setSite] = useState(null); // BoredSquad's address, if it's there
  const shareBase = useRef(null);
  const [broken] = useErrorBoundary((error) => console.error(error));

  const toast = useMemo(() => {
    let timer;
    return (text) => {
      clearTimeout(timer);
      setMessage(text);
      timer = setTimeout(() => setMessage(null), 3600);
    };
  }, []);

  useEffect(() => {
    let clearing = 0;
    let revealing = 0;
    let count = 0;

    const calm = () => {
      clearTimeout(clearing);
      clearTimeout(revealing);
      setShow(null);
    };

    function receive({ view: next, effects }) {
      count++;
      if (next.clock) {
        // The server says how long is left; turn that into times on this device's clock.
        const now = performance.now();
        const { toGo, left, total } = next.clock;
        const goAt = now + toGo;
        next.clock = { goAt, endsAt: now + left, total, key: `${next.round.number} ${next.phase} ${next.round.turns} ${Boolean(next.round.vote?.among)}` };
      }
      for (const effect of effects) {
        const { type } = effect;
        if (DRAMA[type]) {
          calm();
          setShow({ ...effect, key: count });
          play('hush');
          revealing = setTimeout(() => {
            const good = type === 'caught' || (type === 'guess' && effect.right);
            play(good ? 'reveal' : 'quack');
            buzz([40, 60, 90]);
          }, type === 'guess' ? 1100 : REVEAL);
          clearing = setTimeout(() => setShow(null), DRAMA[type]);
        } else if (type === 'deal') {
          calm();
          play('deal');
        } else if ((type === 'turn' || type === 'first') && next.round.turn === next.you) {
          buzz([60, 40, 60]);
          play('turn');
          setMenu(false);
        } else if (type === 'hint' && effect.by !== next.you) play('hint');
        else if (type === 'vote' || type === 'runoff') play('vote');
        else if (type === 'say') play('hint');
        else if (type === 'allowed') play('reveal');
        else if (type === 'final') play('final');
        else if (type === 'join') play('hint');
      }
      if (next.phase !== 'guess' && next.phase !== 'over') calm();
      setView(next);
      const path = `/${next.code}`;
      if (location.pathname !== path) history.replaceState(null, '', path + location.search);
      setReady(true);
    }

    const forget = () => {
      calm();
      stopPlaying();
      setView(null);
      setMenu(false);
    };

    const stop = listen((kind, note) => {
      if (kind === 'down') return setOnline(false);
      if (kind === 'up') return setOnline(true);
      if (kind === 'gone') {
        forget();
        setOnline(true);
        const home = () => setReady(true);
        const code = codeInAddress();
        if (AS) sitDown(code ? 'join' : 'create', { code, name: AS }).catch(home);
        else home();
        return undefined;
      }
      if (note.hello) {
        shareBase.current = note.hello.share;
        setSite(note.hello.site);
      }
      if (note.view) receive(note);
      if (note.bye) {
        forget();
        history.replaceState(null, '', '/' + location.search);
        if (note.bye === 'elsewhere') toast('You opened this game in another tab');
      }
      return undefined;
    });
    start();
    return stop;
  }, []);

  const table = useMemo(() => {
    if (!view) return null;
    const people = new Map(view.players.map((p) => [p.id, p]));
    return { view, me: people.get(view.you), who: (id) => people.get(id), isHost: view.host === view.you, toast };
  }, [view]);

  useEffect(() => setMenu(false), [view?.phase]);

  // /test shows several players side by side and needs to know which game to join.
  useEffect(() => {
    if (view && parent !== window) parent.postMessage({ duckling: view.code }, location.origin);
  }, [view?.code]);

  if (broken) {
    return html`
      <div class="app"><main class="oops">
        <h2>Something went wrong on this screen</h2>
        <p>Your place in the game is safe.</p>
        <button class="big" onClick=${() => location.reload()}>Rejoin the game</button>
      </main></div>`;
  }
  if (!ready) return html`<div class="app"><p class="loading">${online ? 'Loading…' : 'Connecting…'}</p></div>`;

  const address = view && `${shareBase.current ?? location.origin}/${view.code}`;
  const openMenu = () => setMenu(true);
  const inRound = view && ['hints', 'vote', 'guess', 'over'].includes(view.phase);

  return html`
    <div class="app">
      <${Table.Provider} value=${table}>
        ${!view && html`<${Home} key=${codeInAddress()} invited=${codeInAddress()} site=${site} toast=${toast} />`}
        ${view?.phase === 'lobby' && html`<${Lobby} address=${address} openMenu=${openMenu} />`}
        ${view?.phase === 'deal' && html`<${Deal} key=${view.round.number} openMenu=${openMenu} />`}
        ${inRound && html`<${Round} key=${view.round.number} show=${show} openMenu=${openMenu} />`}
        ${view?.phase === 'final' && html`<${Final} site=${site} openMenu=${openMenu} />`}
        ${view && html`<${Menu} open=${menu} close=${() => setMenu(false)} address=${address} />`}
      </${Table.Provider}>
      ${!online && html`<p class="offline" role="status">Reconnecting…</p>`}
      ${message && html`<p class="toast" role="status" key=${message}>${message}</p>`}
    </div>`;
}

// ---------------------------------------------------------------- menu

function Menu({ open, close, address }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current.open) dialog.current.close();
  }, [open]);
  return html`
    <dialog ref=${dialog} class="menu" onClose=${close} onClick=${(e) => e.target === dialog.current && close()}>
      ${open && html`<${Details} address=${address} close=${close} />`}
    </dialog>`;
}

const SKIPS = { deal: 'Start the hints now', hints: 'Skip this turn', vote: 'End the vote now' };

function Details({ address, close }) {
  const { view, me, isHost, toast } = useTable();
  const [run] = useAction();
  const [quiet, setQuiet] = useState(isMuted());
  const [leaving, setLeaving] = useState(false);
  const [removing, setRemoving] = useState(null);
  const points = new Map(view.scores?.map((s) => [s.id, s.total]));
  const people = view.players.filter((p) => !p.gone);

  return html`
    <div class="sheet">
      <button class="plain corner" onClick=${close} aria-label="Close"><${Icon} name="close" /></button>
      <section>
        <h2>Game ${view.code}</h2>
        <button class="small" onClick=${() => share(address, toast)}><${Icon} name="share" size=${20} />Send the link</button>
      </section>
      <section>
        <h3>Players</h3>
        <ul class="people">
          ${people.map((p) => html`
            <li key=${p.id}>
              <${Bird} id=${p.id} size=${40} />
              <span>${p.name}${p.id === me.id ? ' (you)' : ''}<small>${[!p.online && 'Away', points.has(p.id) && plural(points.get(p.id), 'point')].filter(Boolean).join(', ')}</small></span>
              ${isHost && p.id !== me.id && (removing === p.id
                ? html`<button class="link" onClick=${() => run(() => ask('kick', { id: p.id }))}>Yes, remove</button>`
                : html`<button class="link" onClick=${() => setRemoving(p.id)}>Remove</button>`)}
            </li>`)}
        </ul>
      </section>
      <details class="fold"><summary>How to play</summary><${Rules} /></details>
      <section class="controls">
        ${isHost && SKIPS[view.phase] && html`<button class="link" onClick=${() => run(async () => { await ask('skip'); close(); })}>${SKIPS[view.phase]}</button>`}
        <button class="link" onClick=${() => { setMuted(!quiet); setQuiet(!quiet); }}>${quiet ? 'Turn sound on' : 'Turn sound off'}</button>
        ${leaving
          ? html`<button class="link danger" onClick=${() => run(async () => { standUp(); await ask('leave'); })}>Yes, leave the game</button>`
          : html`<button class="link" onClick=${() => setLeaving(true)}>Leave the game</button>`}
      </section>
    </div>`;
}

// Phone keyboards cover the page instead of resizing it, so follow the part that's visible.
const visible = window.visualViewport;
function fit() {
  document.documentElement.style.setProperty('--height', `${visible.height}px`);
  document.documentElement.style.setProperty('--shift', `${visible.offsetTop}px`);
}
if (visible) {
  visible.addEventListener('resize', fit);
  visible.addEventListener('scroll', fit);
  fit();
}

render(html`<${App} />`, document.getElementById('root'));
