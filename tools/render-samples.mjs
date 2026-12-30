/** Renders the film engine output to PNGs so the look can be reviewed outside a phone. */
import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { develop, fitWithin } from '../src/develop/engine.ts';
import { applyLook, starterRecipe } from '../src/develop/looks.ts';

const bytes = fs.readFileSync('assets/demo-scene.jpg');
const raw = jpeg.decode(bytes, { useTArray: true, formatAsRGBA: true });
const photo = { data: new Uint8ClampedArray(raw.data), width: raw.width, height: raw.height };
const small = fitWithin(photo, 900);

const variants = [
  { file: 'sample-honey-white.png', look: 'honey', frame: 'white', stamp: true, tweak: {} },
  { file: 'sample-relic-negative.png', look: 'relic', frame: 'negative', stamp: true, tweak: {} },
  { file: 'sample-mono-specs.png', look: 'mono', frame: 'specs', stamp: false, tweak: {} },
];

for (const v of variants) {
  const base = applyLook(starterRecipe(), v.look);
  const recipe = {
    ...base,
    frameStyle: v.frame,
    dateStamp: v.stamp,
    dateText: "9 05 '26",
    specLine: '3:4 · 24MM · F1.8 · 1/250 · ISO 100',
    ...v.tweak,
  };
  const out = develop(small, recipe);
  const png = new PNG({ width: out.width, height: out.height });
  png.data = Buffer.from(out.data.buffer, out.data.byteOffset, out.data.length);
  const target = path.join('docs/reference', v.file);
  fs.writeFileSync(target, PNG.sync.write(png));
  console.log(`${target}  ${out.width}x${out.height}`);
}
