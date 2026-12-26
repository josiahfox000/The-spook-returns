// Every number that shapes the feel of the game. Seconds and scene pixels.
export const C = {
  minPlayers: 3,
  maxPlayers: 8,
  reveal: 4,
  headStart: 10,
  hunt: 180,
  score: 15,
  playerSpeed: 78,
  monsterEdge: 1.15, // how much faster than a player
  ghostSpeed: 120,
  depth: 0.72, // up/down is foreshortened by the tilted camera
  catchDist: 14,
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
  perTen: 10,
  sunrise: 50,
  perCatch: 100,
  dropGrace: 15,
  resumePause: 3,
  skipAfter: 4, // once only CPUs are left playing, skip to the end of the round
};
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
