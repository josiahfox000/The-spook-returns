import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
rmSync('dist', { recursive: true, force: true });
mkdirSync('dist', { recursive: true });
cpSync('web', 'dist', { recursive: true });
cpSync('node_modules/@fontsource/jersey-10/files/jersey-10-latin-400-normal.woff2', 'dist/pixel.woff2');
await esbuild.build({ entryPoints: ['src/app/main.js'], bundle: true, format: 'esm', splitting: true, outdir: 'dist', minify: true, target: ['es2021'], logLevel: 'warning' });
// Sus House, a separate game on its own page (web/sus, src/sus)
await esbuild.build({ entryPoints: ['src/sus/main.js'], bundle: true, format: 'esm', outdir: 'dist/sus', minify: true, target: ['es2021'], logLevel: 'warning' });
const sv = createHash('sha1').update(readFileSync('dist/sus/main.js')).update(readFileSync('dist/sus/style.css')).digest('hex').slice(0, 8);
writeFileSync('dist/sus/index.html', readFileSync('dist/sus/index.html', 'utf8').replaceAll('?v=dev', '?v=' + sv));
// a new build must never run with an old phone cache
const v = createHash('sha1').update(readFileSync('dist/main.js')).update(readFileSync('dist/style.css')).digest('hex').slice(0, 8);
writeFileSync('dist/index.html', readFileSync('dist/index.html', 'utf8').replaceAll('?v=dev', '?v=' + v));
console.log('built dist/', v);
