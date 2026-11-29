// Fire the SAME "payment succeeded" event N times at once, like retried webhooks
// or a webhook + callback arriving together.
//   npm run race          (5 at once)
//   npm run race -- 20    (20 at once)

import { createDb, seedOrder, counts } from './db.mjs';
import { naiveHandle, safeHandle } from './handlers.mjs';

const N = Number(process.argv[2] ?? 5);

async function run(label, handler) {
  const db = createDb();
  const ref = seedOrder(db);
  const results = await Promise.all(Array.from({ length: N }, () => handler(db, ref)));
  const c = counts(db, ref);
  console.log(`\n${label}: ${N} identical events at once`);
  console.log(`  results:     ${results.join(', ')}`);
  console.log(`  emails sent: ${c.emails}   (should be 1)`);
  console.log(`  stock left:  ${c.stock}    (should be 9)`);
}

await run('NAIVE (check-then-act)', naiveHandle);
await run('SAFE  (unique insert claims it)', safeHandle);
