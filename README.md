# Ugly Duckling

A party game for three or more people, played in the browser on phones or computers. Everyone knows the secret thing except one of you. Give hints, trust nobody, and find out who's bluffing.

## Run it on your computer

1. Install [Node.js](https://nodejs.org), version 18 or newer.
2. Open a terminal in this folder (on Windows, use Command Prompt) and run:

   ```
   npm install
   npm start
   ```

3. Open one of these:

   | To… | Go to |
   | --- | --- |
   | Try it by yourself | `http://localhost:3100/test`, which shows four players on one screen. Set the time for each hint to 60 seconds in the lobby |
   | Play on this computer | `http://localhost:3100` |
   | Play on phones on the same Wi-Fi | The address printed in the terminal, or scan the QR code in the lobby |

It uses port 3100, so it can run at the same time as Contact (3000) and BoredSquad (8080). If 3100 is busy it picks the next free one, and BoredSquad won't find it there. Press Ctrl+C to stop.

**Voice hints on phones** need a secure (https) address, because browsers only allow the microphone there. They work on the computer running the game. The Contact README explains how to get a temporary https address with Cloudflare. For this game the command is `cloudflared tunnel --url http://localhost:3100`.

## The rules, as built

1. Everyone gets a card. All but one of you see the same thing, such as "Pizza". The Ugly Duckling's card says so, and shows the category.
2. Someone is picked at random to give the first hint, and it goes clockwise from there. The circle on screen is the order people joined.
3. On your turn, type a hint or record one before your time runs out. Whatever is in your box at zero is sent, and so is a recording you haven't finished.
4. After the last hint, everyone votes. Players who aren't in the same room can type to each other while they decide. Nobody sees who voted for whom until it's over.
5. If there's a tie, there's one more vote between the ones who tied. A second tie, or nobody voting, and the Ugly Duckling gets away.
6. If the Ugly Duckling is caught, they get 30 seconds and one guess at the thing.

### Points

| What happened | Points |
| --- | --- |
| You're the Ugly Duckling and the vote misses you | 4 |
| You're the Ugly Duckling, caught, but you name the thing | 2 |
| Everyone else, if the Ugly Duckling is caught and guesses wrong | 2 |
| You voted for the Ugly Duckling, whatever happens next | 1 |

### Settings in the lobby

| Setting | Choices | To start with |
| --- | --- | --- |
| Time for each hint | 15, 30, 45 or 60 seconds | 30 |
| Hints each | 1, 2 or 3 | 2 |
| Time to vote | 30 seconds to 3 minutes | 1 minute |
| Rounds | 3, 5, 8 or 12 | 5 |
| Ugly Duckling sees the category | Yes or no | Yes |
| Categories | Any of the 12 | All |

### The finer points

- **Saying the thing.** The game won't send a typed hint that has the thing in it. The Ugly Duckling isn't stopped, because that would tell them they'd got it. It can't check recordings.
- **Guesses** can have a small typo, and other names count ("Metro" for "Subway"). If a wrong guess was close enough, more than half of the others can press **Count it** and the points move.
- **Joining mid-round.** You watch until the next one.
- **Leaving mid-round.** The round carries on, unless it was the Ugly Duckling or there are fewer than three of you left. Then it ends with no points.
- **Someone wandered off.** The host can skip a turn or end the vote early from the menu.

## Change things

| What | Where |
| --- | --- |
| The categories and what's in them | `server/things.js` |
| What everything scores | `POINTS` at the top of `server/room.js` |
| The lobby's choices and what they start on | `SETTINGS`, in the same file |
| Other limits and pauses | `RULES`, just below it |
| Colours and fonts | The top of `public/style.css` |
| The ducks' feathers and outfits | `public/ducks.js` |

Restart the server after changing anything in `server`, or use `npm run dev`, which does it for you.

## How it fits together

It's built the same way as Contact: plain Node.js with one dependency, `ws`, and a page in plain JavaScript with Preact. There is no build step.

- `server/room.js` is the rules. It also decides what each player is allowed to see, so the thing never reaches the Ugly Duckling's phone.
- `server/words.js` decides whether a guess is right.
- `server/index.js` serves the page, keeps everyone connected, and holds voice hints while the round lasts.
- `server/results.js` sends final scores to the BoredSquad site next door, for players who logged in there. Everyone else plays as a guest, and the game runs fine without the site.
- `public/round.js` is the main screen, and `public/app.js` ties the screens together.

`npm test` runs the tests. Games are kept in memory, so restarting the server ends any game in progress.

To put it online later, host it like Contact, as its own service. The BoredSquad README lists what to set.

## Credits

The fonts are Limelight, Special Elite and Jost. The page uses Preact, htm and uqr. Their licences are in the `licenses` folder.
