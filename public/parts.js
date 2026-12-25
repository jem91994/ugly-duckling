// The small pieces every screen is made of. Everyone is a duck with something to hide.

import { createContext, html, useContext, useEffect, useRef, useState } from './vendor/preact-htm.js';
import { FEATHERS, drawDuck } from './ducks.js';
import { playClip, togglePlay } from './voice.js';

/** What every piece can reach: { view, me, who(id), isHost, toast(message) }. */
export const Table = createContext(null);
export const useTable = () => useContext(Table);

// ---------------------------------------------------------------- icons

const shapes = {
  mic: html`<rect x="8.5" y="2.5" width="7" height="12" rx="3.5" /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3" class="line" />`,
  stop: html`<rect x="6" y="6" width="12" height="12" rx="2" />`,
  play: html`<path d="M7 4.5v15l12.5-7.5z" />`,
  send: html`<path d="M12 20V5M5.5 11 12 4.5l6.5 6.5" class="line" />`,
  menu: html`<path d="M4 7h16M4 12h16M4 17h16" class="line" />`,
  close: html`<path d="m6 6 12 12M18 6 6 18" class="line" />`,
  check: html`<path d="m5 12.5 4.5 4.5L19 7.5" class="line" />`,
  share: html`<path d="M12 15V4M7.5 8 12 3.5 16.5 8M5 13v7h14v-7" class="line" />`,
  card: html`<rect x="5" y="3" width="14" height="18" rx="3" class="line" /><circle cx="12" cy="12" r="3" />`,
};

export function Icon({ name, size = 24 }) {
  return html`<svg class="icon" width=${size} height=${size} viewBox="0 0 24 24" aria-hidden="true">${shapes[name]}</svg>`;
}

// ---------------------------------------------------------------- ducks

/** A duck facing right. `ugly` gives the masked one, and `left` turns it round. */
export function Duck({ feathers, outfit, ugly = false, left = false, size = 60 }) {
  return html`<svg class="duck" width=${size} height=${size} viewBox="-3 -20 110 110" aria-hidden="true" style=${left ? 'transform:scaleX(-1)' : ''} dangerouslySetInnerHTML=${{ __html: drawDuck({ feathers, outfit, ugly }) }}></svg>`;
}

/** One player's duck. The outfit goes by seat, so two ducks with the same feathers don't dress alike. */
export function Bird({ id, size = 40, left = false, ugly = false }) {
  const { who } = useTable();
  const player = who(id);
  if (!player) return null;
  return html`<span class=${`bird ${player.online || player.gone ? '' : 'away'}`} title=${player.name}><${Duck} feathers=${FEATHERS[player.colour]} outfit=${Number(id.slice(1)) - 1} size=${size} left=${left} ugly=${ugly} /></span>`;
}

/** "Ana", "Ana and Ben", "Ana, Ben, and Cal". Your own name becomes "you". */
export function names(ids, { who, me }, { capital = false } = {}) {
  const list = [...ids].sort((a, b) => Number(b === me.id) - Number(a === me.id)).map((id) => (id === me.id ? 'you' : who(id)?.name ?? 'someone'));
  const text = list.length < 3 ? list.join(' and ') : `${list.slice(0, -1).join(', ')}, and ${list.at(-1)}`;
  return capital ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---------------------------------------------------------------- time

/** Seconds left on the clock everyone shares, or null before it starts. Calls onTick once a second. */
export function useClock(clock, onTick) {
  const [left, setLeft] = useState(null);
  const tick = useRef(onTick);
  tick.current = onTick;
  useEffect(() => {
    if (!clock) {
      setLeft(null);
      return undefined;
    }
    let timer;
    const step = () => {
      const now = performance.now();
      if (now < clock.goAt) {
        setLeft(null);
        timer = setTimeout(step, clock.goAt - now);
        return;
      }
      const ms = clock.endsAt - now;
      const seconds = Math.max(0, Math.ceil(ms / 1000 - 0.02));
      setLeft(seconds);
      tick.current?.(seconds);
      if (seconds > 0) timer = setTimeout(step, ms - (seconds - 1) * 1000);
    };
    step();
    return () => clearTimeout(timer);
  }, [clock?.key]);
  return left;
}

export const clockface = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

// ---------------------------------------------------------------- voice clips

export function Clip({ url, seconds, bars, auto = false }) {
  const [progress, setProgress] = useState(0);
  const update = useRef(setProgress).current;
  useEffect(() => { if (auto) playClip(url, update); }, []);
  return html`
    <button type="button" class="clip" onClick=${() => togglePlay(url, update)} aria-label=${progress ? 'Stop' : `Play voice hint, ${plural(Math.max(1, Math.round(seconds)), 'second')}`}>
      <span class="knob"><${Icon} name=${progress ? 'stop' : 'play'} size=${20} /></span>
      <span class="bars">${bars.map((bar, i) => html`<i key=${i} class=${progress > i / bars.length ? 'done' : ''} style=${`--h:${Math.max(8, bar)}%`}></i>`)}</span>
      <span class="time">${clockface(seconds)}</span>
    </button>`;
}

export const voiceUrl = ({ view }, hint) => `/voice/${view.code}/${hint.voice.id}`;

/** Runs a server action from a button, and shows the reason if it's refused. */
export function useAction(tell) {
  const table = useTable();
  const toast = tell ?? table.toast;
  const [busy, setBusy] = useState(false);
  const run = async (action) => {
    if (busy) return undefined;
    setBusy(true);
    try {
      return await action();
    } catch (error) {
      toast(error.message);
      return undefined;
    } finally {
      setBusy(false);
    }
  };
  return [run, busy];
}
