// Add ₦0.10 ten thousand times. You expect ₦1,000.
// Run: node js/float-drift.mjs

const N = 10_000;

let floatNaira = 0;
for (let i = 0; i < N; i++) floatNaira += 0.1; // naira as a float

let kobo = 0;
for (let i = 0; i < N; i++) kobo += 10; // 10 kobo as an integer

console.log('0.1 + 0.2           =', 0.1 + 0.2);
console.log(`float naira total   = ${floatNaira}`);
console.log(`float === 1000?     = ${floatNaira === 1000}`);
console.log(`integer kobo total  = ${kobo} kobo = ₦${kobo / 100}`);
console.log(`kobo === 100000?    = ${kobo === 100_000}`);
