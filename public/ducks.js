// Drawing the ducks. Everyone is a shady character with their own feathers and their
// own outfit. It's all plain SVG text, so the icons can be made from it too.
//
// The duck faces right in a box 102 wide and 90 tall, and hats stick out above it.

export const FEATHERS = ['#e6e0d2', '#c98792', '#c9a24a', '#83a58b', '#bd6a46', '#9d89b5', '#86a6bf', '#a9474c', '#9fa056', '#a88a68', '#5b9793', '#93628a'];

const INK = '#0b0d10';
const SHADE = `fill="${INK}"`;

// The body from the neck down, which is what coats cover.
const BODY = 'M6 50c-3 20 9 37 41 37 26 0 43-9 43-23 0-6-2-11-6-15l-16 5-20-14c-6 5-10 7-16 8-10 2-19 3-26 2z';

/** A buttoned-up coat with the collar turned up, a belt and a sleeve. */
const coat = (cloth, dark) => `
  <path d="${BODY}" fill="${cloth}"/>
  <path d="M5 62c8 11 24 16 44 16 18 0 32-5 40-13-1 14-18 22-42 22C20 87 7 77 5 62z" ${SHADE} opacity=".25"/>
  <path d="M6 66c22 9 58 9 84-2l-1 6c-26 11-58 11-81 2z" fill="${dark}"/>
  <path d="M66 65h10v8H66z" fill="none" stroke="#c9b27a" stroke-width="2"/>
  <path d="M22 53c9-5 26-4 34 3-3 12-13 16-21 13-8-2-12-9-13-16z" fill="${dark}"/>
  <path d="M43 34 68 55l-9 10-20-18z" fill="${cloth}"/><path d="M43 34 68 55l-9 10-20-18z" ${SHADE} opacity=".3"/>
  <path d="m68 55 21-15 4 12-17 12z" fill="${cloth}"/><path d="m68 55 21-15 4 12-17 12z" ${SHADE} opacity=".12"/>
  <circle cx="73" cy="79" r="1.8" fill="${dark}"/><circle cx="62" cy="81" r="1.8" fill="${dark}"/>`;

/** A felt hat pulled down low, with its shadow falling over the eye. */
const fedora = (felt, band) => `
  <path d="M50 15c14-4 32-5 43-1l-2 9c-13-4-27-3-39 1z" ${SHADE} opacity=".35"/>
  <path d="M51 13C51-4 57-13 64-12c4 1 7 3 10 2 4-1 8-3 12 1 4 5 5 13 5 21z" fill="${felt}"/>
  <path d="M51 13c0-3 0-6 1-9 13-5 27-5 38-1l1 9z" fill="${band}"/>
  <path d="M38 19c4-7 20-11 36-11 13 0 26 2 29 7 0 4-10 2-26 2-15 0-28 5-37 5-2 0-3-1-2-3z" fill="${felt}"/>
  <path d="M57-7c3-4 6-4 9-2" stroke="#fff" stroke-opacity=".22" stroke-width="2" fill="none" stroke-linecap="round"/>`;

const glasses = `<path d="M62 21h36" stroke="${INK}" stroke-width="3"/><path d="M64 20h15c1 9-2 13-7 13s-8-5-8-13zM83 20h11c1 8-1 12-5 12s-6-4-6-12z" ${SHADE}/><path d="m67 23 4 5" stroke="#fff" stroke-opacity=".6" stroke-width="1.8" stroke-linecap="round"/>`;

const outfits = [
  // The private eye: trench coat and fedora
  () => coat('#a78d66', '#6d5a3d') + fedora('#4a4036', INK),
  // The femme fatale: tilted hat, net veil and pearls
  () => `
    <path d="M58 14c10-5 24-6 34-1l1 17c-11 6-25 6-36 0z" ${SHADE} opacity=".22"/>
    <path d="m58 15 34 14M57 23l24 10M69 11l24 11M92 13 58 29M93 21 72 33M81 10 57 21" stroke="${INK}" stroke-width="1" opacity=".75"/>
    <path d="M49 10C54-1 78-9 95 4c2 4 0 7-4 7-14-4-27-2-38 4-4 0-6-2-4-5z" fill="#2b2f38"/>
    <path d="M56 5C46-6 42-14 48-20c6 6 11 13 15 21z" fill="#a51d2a"/>
    ${[[52, 45], [57, 50], [63, 53.5], [70, 55], [77, 54], [83, 50.5]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.1" fill="#f2ecdd"/>`).join('')}`,
  // The banker: bowler, monocle and bow tie
  () => `
    <path d="M53 11C52-9 60-15 71-15s20 6 19 26z" fill="#2b2f38"/><path d="M53 11c0-3 0-4 1-7h36v7z" fill="#5c1a22"/>
    <path d="M45 9c8 5 45 5 53 0 3 5-7 9-27 9S42 14 45 9z" fill="#2b2f38"/>
    <circle cx="75" cy="26" r="8.2" fill="none" stroke="#d8bd76" stroke-width="2.2"/><path d="M71 34c-3 8-6 12-12 17" stroke="#d8bd76" stroke-width="1.2" fill="none"/>
    <path d="m74 53-13-7v14zM74 53l12-8 1 14z" ${SHADE}/><circle cx="74" cy="53" r="3.2" fill="#5c1a22"/>`,
  // The informant: headscarf and dark glasses
  () => `
    <path d="M89 17C86 5 78 1 69 2 53 3 45 16 48 33c1 7 0 10-4 15l24 8 9-8c-10-3-17-11-17-19 0-9 13-13 29-12z" fill="#6f1722"/>
    <path d="m66 53 15 11-3-16zM66 53l2 17 7-10z" fill="#8f2230"/>${glasses}`,
  // The inspector: deerstalker and checked cape
  () => `
    <path d="${BODY}" fill="#5c5f52"/><path d="M14 54v24M27 52v33M40 45v42M53 47v40M66 56v30M79 52v29M7 62h83M9 74h78" stroke="#33362d" stroke-width="2.2"/>
    <path d="M42 36 68 56l-12 9-18-17z" fill="#44473c"/><path d="m68 56 20-13 4 10-16 11z" fill="#4e5145"/>
    <path d="M52 12C52-5 61-11 71-11S90-4 91 12z" fill="#77725a"/><path d="M61-8v20M71-11v23M81-9v21M53 1h37" stroke="#45432f" stroke-width="2"/>
    <path d="M90 9c8 1 13 4 14 9-7 0-13-2-19-4zM53 9c-7 2-12 6-12 12 7 0 12-3 18-7z" fill="#5a563f"/><path d="M50 11c12-3 30-3 42 0v4c-13-3-29-3-41 0z" fill="#45432f"/>
    <path d="M94 34c1 9 2 13 6 13h7V37h-8" fill="#5b3320"/>`,
  // The newsboy: flat cap and scarf
  () => `
    <path d="M46 12C48-5 68-10 86-2c6 3 9 7 9 12 6 0 9 3 10 7-9 0-17-3-26-3-12 0-21 4-30 4-3 0-4-3-3-6z" fill="#4c4a47"/>
    <path d="M68-6c-3 6-4 12-3 20M85-2c-3 4-4 8-4 14" stroke="${INK}" stroke-opacity=".5" stroke-width="1.8" fill="none"/><circle cx="70" cy="-7" r="2.6" fill="#2e2c2a"/>
    <path d="M46 40c10 12 28 14 41 6l4 8c-14 11-37 9-50-6z" fill="#7a2029"/><path d="m55 53-6 21 10 2 5-20z" fill="#61161f"/>`,
  // The heavy: black overcoat, black hat and dark glasses
  () => coat('#3d424c', '#20232a') + glasses + fedora('#2f333d', '#8b1b27'),
  // The magician: top hat and white tie
  () => `
    <path d="${BODY}" fill="#272a33"/><path d="M49 42 68 62l16-13-6 27z" fill="#ded8c8"/><path d="m49 42 18 34-24-18zM84 49l5 8-12 20z" fill="#3c404b"/>
    <path d="m71 56-9-5v10zM71 56l9-6v11z" fill="#f2ecdd"/>
    <path d="M55 10 52-18h38l-3 28z" fill="#2b2f38"/><path d="m55 9-1-8h34l-1 8z" fill="#8b1b27"/><path d="M58-14 60 0" stroke="#fff" stroke-opacity=".25" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M45 9c8 5 44 5 52 0 3 5-7 8-26 8S42 14 45 9z" fill="#2b2f38"/>`,
];

export const OUTFITS = outfits.length;

/** The inside of one duck. `outfit` is a number, or null for bare feathers. `ugly` is the one who did it. */
export function drawDuck({ feathers = FEATHERS[0], outfit = null, ugly = false }) {
  const skin = ugly ? '#79756d' : feathers;
  const body = `
    <path d="M7 42c7 6 16 7 25 4 7-2 12-5 16-9-4-15 5-29 20-29 13 0 22 10 22 22 0 9-4 14-7 19 4 5 6 10 6 15 0 14-17 23-42 23C20 87 7 76 5 60c-1-7 0-13 2-18z" fill="none" stroke="#c4d2da" stroke-opacity=".4" stroke-width="3"/>
    ${ugly ? '<path d="M62 11 55-3M68 9l1-14M74 10l9-11" stroke="#4b4741" stroke-width="3.6" stroke-linecap="round" fill="none"/>' : ''}
    <path d="M81 25c9-2 18 1 19 6 1 6-10 9-20 6z" fill="${ugly ? '#3f3b36' : '#c8762c'}"/><path d="M80 32c7 1 14 1 20-1 0 6-10 9-20 6z" ${SHADE} opacity=".3"/>
    <path d="M7 42c7 6 16 7 25 4 7-2 12-5 16-9-4-15 5-29 20-29 13 0 22 10 22 22 0 9-4 14-7 19 4 5 6 10 6 15 0 14-17 23-42 23C20 87 7 76 5 60c-1-7 0-13 2-18z" fill="${skin}"/>
    <path d="M89 62c1 15-16 25-42 25C20 87 7 76 5 60c8 12 24 17 44 17 18 0 33-5 40-15z" ${SHADE} opacity=".28"/>
    <path d="M48 37c-4-15 5-29 20-29-9 6-12 18-7 29 2 6 1 12-5 16z" ${SHADE} opacity=".16"/>
    <path d="M27 58c9-7 26-7 35 1-3 11-13 16-22 14-8-1-13-7-13-15z" ${SHADE} opacity=".26"/>`;
  if (ugly) {
    // Striped jersey, mask, and a plaster: guilty as anything.
    return `${body}
      <path d="${BODY}" fill="#d8d2c4"/><path d="M8 56c22 4 34-2 41-8M6 66c24 7 42 2 56-8M10 76c26 7 54 3 78-14M24 84c20 4 46 0 62-12" stroke="#17181c" stroke-width="5.4" fill="none"/>
      <path d="M5 62c8 11 24 16 44 16 18 0 32-5 40-13-1 14-18 22-42 22C20 87 7 77 5 62z" ${SHADE} opacity=".3"/>
      <path d="M49 21c12-6 30-7 41-1 2 6 0 11-5 13-6 1-8-3-13-3-7 0-14 3-23 2-1-4-1-7 0-11z" fill="#17181c"/><path d="m50 22-14-5 4 8-6 6 15 0z" fill="#17181c"/>
      <ellipse cx="75" cy="25" rx="5.4" ry="4.4" fill="#f2ecdd"/><circle cx="77" cy="25.4" r="2.5" ${SHADE}/><path d="m68 19 14 4" stroke="#17181c" stroke-width="3.4"/>
      <path d="m57 40 9 6M63 38l-3 9" stroke="#c9b08c" stroke-width="3.4" stroke-linecap="round"/>`;
  }
  // A heavy eyelid, so everyone looks like they know something.
  const eye = `<circle cx="75" cy="26" r="5" fill="#f5efe0"/><circle cx="76.6" cy="27" r="2.7" ${SHADE}/><path d="M69 26c0-8 12-8 12-1z" fill="${skin}"/><path d="M69 26c0-8 12-8 12-1z" ${SHADE} opacity=".3"/><path d="m68.6 26.2 12.8-1" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`;
  return body + eye + (outfit === null ? '' : outfits[outfit % OUTFITS]());
}
