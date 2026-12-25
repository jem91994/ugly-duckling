// Everything outside a round: arriving, gathering in the lobby, and the final scores.

import { html, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { renderSVG } from './vendor/uqr.js';
import { ask, remembered, sitDown } from './net.js';
import { account, beGuest, leaderboardLink, loginLink } from './account.js';
import { Bird, Duck, Icon, names, plural, useAction, useTable } from './parts.js';
import { FEATHERS } from './ducks.js';
import { Rules } from './rules.js';

// ---------------------------------------------------------------- arriving

export function Home({ invited, site, toast }) {
  const [member, setMember] = useState(account());
  const [name, setName] = useState(remembered.name() || member?.name || '');
  const [code, setCode] = useState('');
  const [host, setHost] = useState(null); // who's in the game this link points to
  const [run, busy] = useAction(toast);
  const nameInput = useRef(null);

  useEffect(() => {
    if (invited) ask('look', { code: invited }).then(setHost, () => {});
  }, [invited]);

  const enter = (action, details) => run(async () => {
    if (!name.trim()) {
      nameInput.current.focus();
      throw new Error('Type your name first.');
    }
    remembered.saveName(name.trim());
    await sitDown(action, { ...details, name, pass: member?.pass });
  });

  const joining = invited && host?.found;
  const submit = (event) => {
    event.preventDefault();
    if (joining) enter('join', { code: invited });
    else if (code.length === 4) enter('join', { code });
    else enter('create', {});
  };

  return html`
    <main class="home">
      <div class="scene" aria-hidden="true">
        <i class="lamp"></i>
        <span style="left:5%;top:36%"><${Duck} size=${84} outfit=${0} /></span>
        <span style="left:26%;top:22%"><${Duck} size=${72} feathers=${FEATHERS[4]} outfit=${7} /></span>
        <span style="left:71%;top:27%"><${Duck} size=${80} feathers=${FEATHERS[1]} outfit=${1} left /></span>
        <span class="odd" style="left:40%;top:42%"><${Duck} size=${112} ugly /></span>
        <i class="rain"></i>
      </div>
      <div class="welcome">
        <h1>Ugly Duckling</h1>
        <p class="pitch">Everyone knows the secret thing except one of you. Give hints, trust nobody, and find out who’s bluffing.</p>
        ${invited && host && !host.found && html`<p class="notice">Game ${invited} has ended. You can start a new one.</p>`}
        ${joining && html`<p class="notice">${host.names.length ? `${list(host.names)} ${host.names.length === 1 ? 'is' : 'are'} in game ${invited}.` : `You’re invited to game ${invited}.`}</p>`}
        <form class="enter" onSubmit=${submit}>
          <label>Your name
            <input id="name" ref=${nameInput} value=${name} maxlength="16" autocomplete="nickname" enterkeyhint="go" onInput=${(e) => setName(e.target.value)} />
          </label>
          ${joining
            ? html`<button class="big" disabled=${busy}>Join the game</button>`
            : html`
              <button type="button" class="big" disabled=${busy} onClick=${() => enter('create', {})}>Start a game</button>
              <div class="join">
                <label>Got a code?
                  <input id="code" class="code" value=${code} maxlength="4" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck=${false} placeholder="ABCD"
                    onInput=${(e) => { const next = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); setCode(next); e.target.value = next; }} />
                </label>
                <button class="big quiet" disabled=${busy || code.length !== 4}>Join</button>
              </div>`}
        </form>
        ${member
          ? html`<p class="account">Your scores save to ${member.name} on BoredSquad. <button class="link" onClick=${() => { beGuest(); setMember(null); }}>Play as a guest</button></p>`
          : site && html`<p class="account"><a class="link" href=${loginLink(site, invited)}>Log in to BoredSquad</a> to save your scores</p>`}
        <details class="fold"><summary>How to play</summary><${Rules} /></details>
      </div>
    </main>`;
}

const list = (people) => (people.length < 3 ? people.join(' and ') : `${people.slice(0, -1).join(', ')}, and ${people.at(-1)}`);

// ---------------------------------------------------------------- gathering

const LABELS = {
  turn: ['Time for each hint', (n) => `${n}s`],
  laps: ['Hints each', (n) => n],
  vote: ['Time to vote', (n) => (n < 60 ? `${n}s` : `${n / 60}m`.replace('.5', '½'))],
  rounds: ['Rounds', (n) => n],
  showCategory: ['Ugly Duckling sees the category', (on) => (on ? 'Yes' : 'No')],
};

export function Lobby({ address, openMenu }) {
  const { view, me, who, isHost, toast } = useTable();
  const [run, busy] = useAction();
  const people = view.players.filter((p) => !p.gone);
  const missing = Math.max(0, view.minPlayers - people.length);

  return html`
    <main class="lobby">
      <header class="topbar"><span>Game code</span><button class="plain" onClick=${openMenu} aria-label="Menu"><${Icon} name="menu" /></button></header>
      <div class="lobbybody">
        <section class="invite">
          <div>
            <p class="gamecode" aria-label=${`Game code ${[...view.code].join(' ')}`}>${view.code}</p>
            <p>Friends can scan this, open the link, or type the code.</p>
            <button class="small" onClick=${() => share(address, toast)}><${Icon} name="share" size=${20} />Send the link</button>
          </div>
          <div class="qr" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: renderSVG(address, { border: 1, pixelSize: 10 }) }}></div>
        </section>

        <section class="flock" aria-label="Players">
          ${people.map((p, i) => html`
            <div class="person" key=${p.id}><${Bird} id=${p.id} size=${76} left=${i % 2 === 1} /><span>${p.name}${p.id === me.id ? ' (you)' : p.online ? '' : ' (away)'}</span></div>`)}
          ${Array.from({ length: missing }, (_, i) => html`<div class="person empty" key=${`e${i}`}><span class="ripple"></span><span>Waiting…</span></div>`)}
        </section>

        <${Settings} />
      </div>
      <footer class="dock">
        ${isHost
          ? html`<button class="big" disabled=${busy || missing > 0} onClick=${() => run(() => ask('start'))}>${missing ? `You need ${plural(missing, 'more player')}` : 'Start'}</button>`
          : html`<p class="waiting">${missing ? `Waiting for ${plural(missing, 'more player')}` : `Waiting for ${who(view.host)?.name ?? 'the host'} to start`}</p>`}
      </footer>
    </main>`;
}

function Settings() {
  const { view, isHost } = useTable();
  const [run] = useAction();
  const { settings, choices, categories } = view;
  const set = (key, value) => run(() => ask('set', { key, value }));
  const on = settings.categories;

  if (!isHost) {
    return html`
      <section class="settings">
        <h2>This game</h2>
        <dl>${Object.entries(LABELS).map(([key, [label, show]]) => html`<div key=${key}><dt>${label}</dt><dd>${show(settings[key])}</dd></div>`)}</dl>
        <p>Categories: ${on.length === categories.length ? 'all of them' : categories.filter((c) => on.includes(c.id)).map((c) => c.name).join(', ')}</p>
      </section>`;
  }
  return html`
    <section class="settings">
      <h2>Settings</h2>
      ${Object.entries(LABELS).map(([key, [label, show]]) => html`
        <div class="setting" role="group" aria-label=${label} key=${key}>
          <span>${label}</span>
          <div class="segments">${choices[key].map((value) => html`<button key=${value} aria-pressed=${settings[key] === value} onClick=${() => set(key, value)}>${show(value)}</button>`)}</div>
        </div>`)}
      <div class="categories" role="group" aria-label="Categories">
        <div class="cathead"><span>Categories</span>${on.length < categories.length && html`<button class="link" onClick=${() => set('categories', categories.map((c) => c.id))}>Turn all on</button>`}</div>
        <div class="chips">
          ${categories.map(({ id, name }) => html`<button key=${id} class="chip" aria-pressed=${on.includes(id)} onClick=${() => set('categories', on.includes(id) ? on.filter((c) => c !== id) : [...on, id])}>${on.includes(id) && html`<${Icon} name="check" size=${16} />`}${name}</button>`)}
        </div>
      </div>
    </section>`;
}

export async function share(address, toast) {
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      await navigator.share({ title: 'Ugly Duckling', text: 'Play Ugly Duckling with me', url: address });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(address);
  } catch {
    // Plain http pages can't use the clipboard directly.
    const box = Object.assign(document.createElement('textarea'), { value: address });
    document.body.append(box);
    box.select();
    document.execCommand('copy');
    box.remove();
  }
  toast('Link copied');
}

// ---------------------------------------------------------------- the final scores

export function Final({ site, openMenu }) {
  const table = useTable();
  const { view, who, isHost } = table;
  const { scores } = view;
  const [run, busy] = useAction();
  const winners = scores.filter((s) => s.rank === 1);
  const title = !(scores[0]?.total > 0)
    ? 'Nobody scored this time'
    : winners.length > 2 ? `${winners.length}-way tie for first` : winners.length > 1
      ? `${names(winners.map((s) => s.id), table, { capital: true })} tie for first`
      : winners[0].id === view.you ? 'You win!' : `${who(winners[0].id).name} wins!`;
  const [first, second, third] = scores;
  const did = ({ escapes, guesses, spots }) => [escapes && `got away ${times(escapes)}`, guesses && `guessed the thing ${times(guesses)}`, spots && `spotted the Ugly Duckling ${times(spots)}`].filter(Boolean).join(', ');

  return html`
    <main class="final">
      <header class="topbar"><span>Final scores</span><button class="plain" onClick=${openMenu} aria-label="Menu"><${Icon} name="menu" /></button></header>
      <div class="finalbody">
        <h1>${title}</h1>
        <div class="podium" aria-hidden="true">
          ${[second, first, third].map((s, i) => s && html`<div class=${`step place-${s.rank}`} key=${s.id}><${Bird} id=${s.id} size=${s.rank === 1 ? 116 : 84} left=${i === 2} /><b>${s.rank}</b></div>`)}
        </div>
        <ol class="standings">
          ${scores.map((s) => html`
            <li key=${s.id} class=${s.id === view.you ? 'you' : ''}><i>${s.rank}</i><${Bird} id=${s.id} size=${40} /><span>${who(s.id).name}<small>${capital(did(s))}</small></span><b>${s.total}</b></li>`)}
        </ol>
        ${site && html`<p class="account"><a class="link" href=${leaderboardLink(site)} target="_blank">See the leaderboard</a></p>`}
      </div>
      <footer class="dock">
        ${isHost
          ? html`<button class="big" disabled=${busy} onClick=${() => run(() => ask('playAgain'))}>Play again</button>`
          : html`<p class="waiting">Waiting for ${who(view.host)?.name ?? 'the host'} to start another game</p>`}
      </footer>
    </main>`;
}

const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
