// What the artist needs to know about the map: where doors, windows and tall furniture are.
import { ROOMS, KINDS, FRONT, doorsOf } from '../src/core/map.js';
console.log(JSON.stringify(ROOMS.map((r, i) => ({ windows: r.windows, doors: doorsOf(i), tall: r.items.filter((t) => KINDS[t.k].h > 34 && t.y < 112).map((t) => [t.x, KINDS[t.k].w, KINDS[t.k].h]).concat(i === FRONT.room ? [[FRONT.x, 56, 72]] : []) }))));
