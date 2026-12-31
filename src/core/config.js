// Every number that shapes the feel of the game. Seconds and scene pixels.
export const C = {
  minPlayers: 3,
  maxPlayers: 8,
  reveal: 4,
  headStart: 10,
  hunt: 0, // no time limit; tests set one to keep rounds short
  lampsOut: 2, // unlit lanterns standing around at once
  lampNeed: [0, 3, 4, 5, 6, 6, 7, 7], // lanterns to light, by number of survivors
  lampHold: 4, // seconds of light one takes; two beams are twice as fast
  lampBack: 12, // seconds until the next one turns up
  lampReach: 110,
  score: 15,
  lastBeat: 0.8, // the round stays open this long after the last catch or escape, so everybody sees it
  // AJR mode: they come in fits. Each bolts faster than you can run, staggers, or stops dead and twitches: [chance, speed, shortest, longest].
  bandFits: [[0.45, 1.35, 0.35, 0.9], [0.15, 0.7, 0.3, 0.7], [0.4, 0, 0.6, 1.4]],
  bandEdge: 0.62, // about how fast that makes them overall
  bandNeed: [0, 2, 3, 3, 3, 4, 4, 5, 5], // lanterns, by number of players
  bandPause: 4, // seconds one of them celebrates a catch
  bandRounds: 3,
  bandEar: 1000, // how far away, in steps through the house, you start to hear the song
  playerSpeed: 78,
  monsterEdge: 1.15, // how much faster than a player
  ghostSpeed: 120,
  depth: 0.72, // up/down is foreshortened by the tilted camera
  catchDist: 28, // the Spook's reach
  bandCatch: 14, // AJR mode: there are three of them, so they have to touch you
  catchPause: 2,
  catchLook: 0.1, // both now and this long ago must touch, so a slower phone gets the benefit of the doubt
  lightOn: 45,
  lightOff: 90,
  batteries: 5,
  batteryGain: 0.5,
  batteryBack: 10,
  sniffTrail: 15,
  sniffShow: 5,
  sniffWait: 20,
  hideMax: 30,
  hideWait: 15,
  popOut: 0.33,
  doorSafe: 1,
  doorSafeAgain: 5, // after protection ends
  doorNoReturn: 3,
  ghostWait: 10,
  flicker: 2,
  perLamp: 50, // to everybody whose light helped
  escape: 100,
  perCatch: 100,
  dropGrace: 15,
  resumePause: 3,
  skipAfter: 4, // once only CPUs are left playing, skip to the end of the round
};
/** AJR mode: who hunts you, and the color of the light each one brings. */
export const BAND = [
  { id: 'jack', name: 'Jack', light: [1, 0.55, 0.7] },
  { id: 'adam', name: 'Adam', light: [0.6, 0.78, 1] },
  { id: 'ryan', name: 'Ryan', light: [1, 0.86, 0.5] },
];
export const CHARS = [
  { id: 'percy', short: 'Percy', name: 'Percy Thistle', job: 'The Butler' },
  { id: 'ottilie', short: 'Ottilie', name: 'Dame Ottilie', job: 'The Opera Star' },
  { id: 'brine', short: 'Brine', name: 'Captain Brine', job: 'The Old Sailor' },
  { id: 'basil', short: 'Basil', name: 'Chef Basil', job: 'The Cook' },
  { id: 'fennel', short: 'Fern', name: 'Fern Fennel', job: 'The Gardener' },
  { id: 'quill', short: 'Quill', name: 'Dr. Quill', job: 'The Doctor' },
  { id: 'vane', short: 'Vane', name: 'Rosalind Vane', job: 'The Heiress' },
  { id: 'mort', short: 'Mort', name: 'Uncle Mort', job: 'The Freeloader' },
];
