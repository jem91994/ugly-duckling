import { html } from './vendor/preact-htm.js';

export const Rules = () => html`
  <ol class="rules">
    <li>Everyone gets a card. All but one of you see the same thing on it, such as “Pizza”. One of you is the Ugly Duckling and doesn’t know what it is.</li>
    <li>Take turns giving a hint, clockwise from someone picked at random. Type it or record it before your time runs out. Show the others you know the thing, without handing it to the Ugly Duckling.</li>
    <li>If you’re the Ugly Duckling, listen, work out the thing, and blend in.</li>
    <li>Then talk it over and vote. If there’s a tie, you vote again between the ones who tied. If it’s still tied, the Ugly Duckling gets away.</li>
    <li>If you catch the Ugly Duckling, they get one last chance to name the thing.</li>
  </ol>
  <dl class="points">
    <div><dt>Ugly Duckling, and the vote misses you</dt><dd>4</dd></div>
    <div><dt>Ugly Duckling, caught, but you name the thing</dt><dd>2</dd></div>
    <div><dt>Everyone else, if the Ugly Duckling is caught and guesses wrong</dt><dd>2</dd></div>
    <div><dt>You voted for the Ugly Duckling, whatever happens next</dt><dd>1</dd></div>
  </dl>`;
