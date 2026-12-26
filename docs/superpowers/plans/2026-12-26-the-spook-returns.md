# The Spook Returns Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone-only, room-code horror party game for 3 to 8 players.

**Architecture:** The rules are one plain-JSON state object advanced by pure functions (`src/core`), so any phone can referee and a checkpoint is just `JSON.stringify`. A transport (`src/net`) hides Firebase + WebRTC, with a same-browser stand-in for tests. Art and sound are baked offline by Python into PNG/MP3; a WebGL2 renderer lights them.

**Tech Stack:** JavaScript, esbuild, Firebase 13, WebGL2, WebRTC, node:test, Playwright, Python (numpy, Pillow) for assets.

**Spec:** `docs/superpowers/specs/2026-12-26-the-spook-returns-design.md`

## Global Constraints

- 3 to 8 players. Round 180 s, head start 10 s, scores 15 s.
- Battery 45 s on / 90 s off, zero = light out only. 5 pickups, +50%, respawn in another room after 10 s.
- Monster 15% faster; 2 s pause after a catch. Sniff 15 s trail, 5 s shown, 20 s wait. Disguise 30 s max, 15 s wait, 0.33 s pop-out, cannot move or catch.
- Door: 1 s safe, renews 5 s after it ends; no going back for 3 s.
- Ghost powers share a 10 s wait; flicker lasts 2 s.
- Points: 10 per full 10 s, 50 sunrise, 100 per catch.
- Drop: 15 s grace. Referee silent 3 s = handoff; next backup every 2 s; 3 s resume pause.
- Rooms `SP-CODE-n`; database rules unchanged from Deep Spot; join messages under 500 characters.
- Scene 222 px tall, walkable area identical on every phone. No blood or gore. No fast strobing. No Clue names.
- Every sound cue also shows on screen.

## Review Focus

- Creator leaves the page to text the link while alone in the lobby: a friend can still join and the creator returns as owner (Task 4).
- A phone with dead Wi-Fi must not steal the referee job when it reconnects (Task 4: refuse the claim if the old room's checkpoint moved).
- Two people pick the same character or name at once: first one wins, second is told (Task 2).
- Player reloads mid-round: same player, same place (Task 2).
- A disguised monster must block walking and light exactly like real furniture, or the disguise is a tell (Task 2).

## Files

- `src/core/config.js` numbers; `map.js` rooms, doors, furniture, collision; `sim.js` rules; `view.js` what one phone may see; `bot.js` simulated players.
- `src/net/index.js` picks a transport; `local.js`, `firebase.js`, `rtc.js`; `session.js` join, referee, handoff.
- `src/app/main.js` screens; `play.js` prediction, smoothing, HUD; `touch.js`; `audio.js`.
- `src/gfx/gl.js` renderer; `scene.js` turns a view into sprites and lights.
- `tools/art.py`, `tools/sound.py` bake `web/art`, `web/audio`. `web/index.html`, `web/style.css`.

## Tasks

### Task 1: Mansion
**Produces:** `ROOMS[9]` `{name, items:[{k,x,y}], win, candles}`, `KINDS[k]` `{w,d,h}`, `DISGUISES` (6), `doorsOf(room)` -> `[{to,side,x,y}]`, `move(room,x,y,dx,dy,extraItems)` -> `{x,y}`, `spots(room)` free floor points.
- [ ] Tests: every room is reachable from every other; doors are two-way; both passages join the named corners; every door mouth, passage and battery spot is reachable on foot from every door of its room; `move` never ends inside furniture or outside the floor.
- [ ] Implement, pass, commit.

### Task 2: Rules
**Consumes:** Task 1. **Produces:** `newGame(code,pid,seed)`, `join(s,pid,{name,ch})` -> error string or null, `start(s,pid)`, `presence(s,pid,on)`, `input(s,pid,str)`, `step(s,dt)`, `checkpoint(s)`, `resume(json,pid)`, `viewFor(s,pid)`.
Input string: `seq|ax|ay|a|b|k` with `a`,`b` running tap counts, so a lost packet cannot lose a tap.
- [ ] One test per number in Global Constraints, plus Review Focus lines 3 to 5, plus: a round with everybody caught ends early; monster drop cancels the round with no points, defers the turn once, then skips; latecomer is a ghost and gets a turn; checkpoint then resume continues with the same scores, positions and order; ghosts' view shows a disguise as furniture.
- [ ] Implement, pass, commit.

### Task 3: Bots and balance
**Produces:** `botInput(s,pid,mem)` -> input string.
- [ ] Test: 200 rounds with 8 bots finish; mean catches 3 to 5. Tune only spec-marked tunable numbers.

### Task 4: Phones talking
**Produces:** transport `{uid, claim(key), hostExists(key), readPublic(key), host(key), join(key)}`; `createSession({transport,code,name,ch})` with `onView`, `onRoom`, `send`, `input`.
- [ ] Tests with a fake in-memory transport: handoff on silence, on "leaving", second backup when the first is also gone, old referee rejoins as a player, Review Focus lines 1 and 2, Firebase-only phone.
- [ ] Rules test against the Firebase emulator with the unchanged rules file.

### Task 5: Art, sound, renderer
- [ ] Bake rooms, furniture, 8 characters, monster, face, and sounds. Compare a library screenshot to `look-library.png` by eye; look at all nine rooms.

### Task 6: Screens and play
- [ ] Join, lobby, reveal, play HUD per role, caught, ghost, scores, game over, turn-your-phone, settings (soft scares, mute).
- [ ] Browser test: 8 phones play a full shortened game, with the referee closed mid-round. No console errors.

### Task 7: Finish
- [ ] README, deploy workflow, speed check with a slowed browser, fresh review of the whole branch, fix findings.
