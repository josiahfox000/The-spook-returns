# The Spook Returns

A scary party game for 3 to 8 people (best with 6 to 8). Everybody plays on their own phone, with no TV and nothing to install. Each round one of you is the Spook, and the rest light lanterns to unlock the front door and escape.

## Playing
1. Open the game's website, type your name and tap **New game**.
2. Send the link, show the QR code, or read out the 4-letter code.
3. Short on people? Tap **Add a CPU**. One person and two CPUs is enough.
4. Once at least 3 players are in, tap **Start the night** and turn your phones sideways.

Got a TV or computer in the room? Open the page there, pick "Show it on a TV or computer" and type the code to watch the whole mansion, minus the Spook.

**AJR mode:** pick it in the lobby and three CPU band members (affectionate cartoons, not official) hunt everybody. The song is a short preview streamed from Apple, never stored here.

Everybody is the Spook once. Survivors get 50 points for each lantern they help light and 100 for escaping. The Spook gets 100 per catch. If the host's phone locks or leaves, another phone takes over.

## Developer notes
- `npm install`, `npm test` (rules, map, handoff, balance), `npm run e2e` (8 phones in a browser), `npm run test:fb` (Firebase emulators, needs Java and firebase-tools 13).
- `npm run build` writes `dist/`. Pushing to `main` publishes to GitHub Pages.
- `?net=local` plays between tabs of one browser with no Firebase. Add `&hunt=20&score=3` for short rounds. Keys: WASD, J, K.
- `src/core` is the rules (every number is in `config.js`, rooms are in `map.js`), `src/net` connects phones, `src/gfx` draws, `src/app` is the screens and controls.
- One phone referees and sends the others what they can see over direct links, or through Firebase when a direct link fails. Its checkpoint goes to `rooms/SP-CODE-n/public` every second; if it disappears, the next phone opens `SP-CODE-(n+1)` from that checkpoint.
- Shares Deep Spot's Firebase project and its published rules, unchanged (`database.rules.json` is a copy).
- Art and sound are made by code: `node tools/meta.mjs > meta.json && python3 tools/art.py meta.json`, and `python3 tools/sound.py`. Rerun the art after moving doors, windows or furniture.

## Sus House (`/sus/`)
A separate game that lives in this project for now: a real-life hidden-role game for 4 to 16 phones, played around an actual house. Pick up to 20 rooms, walk to each one and do its phone task. Imposters tap shoulders, cut the lights and drain the oxygen.
- `src/sus/engine.js` is the rules and every number (`T`), and runs only on the host's phone. `net.js` is Firebase, `minis.js` the 12 tasks, `main.js` the screens, `sound.js` the sounds. Page and styles are in `web/sus`.
- Uses the same Firebase project and rules, under `rooms/SUS-CODE`. Roles only go to each player's private path and the host's phone.
- The host's phone referees. If it sleeps, the game pauses and gives the time back; a refresh picks the game up again.
- Rule tests: `tests/unit/sus.test.js`. `?emu=1` uses the Firebase emulators.
