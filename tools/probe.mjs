import { createRandom } from '../game/src/random.js';
import { createWorld } from '../game/src/world.js';
const w = createWorld(createRandom(Math.random() * 1e9 | 0));
for (let z = 30; z >= 18; z -= 1) {
  let row = '';
  for (let x = 18; x <= 30; x += 1) {
    const t = w.topBelow(x, z, 20);
    row += String(t).padStart(3);
  }
  console.log(String(z).padStart(2), row);
}
