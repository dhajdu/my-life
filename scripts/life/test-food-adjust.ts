// Checks the arithmetic behind Adjust: a part off, repeats, new servings, Undo.
//   node --experimental-strip-types scripts/life/test-food-adjust.ts
import assert from 'node:assert/strict';

const file = new URL('../../src/lib/life/shared/food-adjust.ts', import.meta.url).href;
const { adjustRow, applyDelta, habitFrom, logValues, reserveRow, toAdjustment, toHabit } = (await import(file)) as typeof import('../../src/lib/life/shared/food-adjust');

const plate = { kcal: 710, protein_g: 35, carbs_g: 85, fat_g: 25 };
const rice = { kcal: -130, protein_g: -2.7, carbs_g: -28, fat_g: -0.3 };
const row = { ...plate, servings: 1, adjustment: null };

// Half the rice off: carbs fall, protein and fat barely move, Undo keeps the full plate.
const half = adjustRow(row, { ...applyDelta(plate, rice), servings: 1, note: 'Half the rice off' });
assert.deepEqual(half, { kcal: 580, protein_g: 32.3, carbs_g: 57, fat_g: 24.7, servings: 1, adjustment: { note: 'Half the rice off', base: { ...plate, servings: 1 } } });

// A second change still goes back to the full plate, and changing back clears it.
const again = adjustRow(half, { ...applyDelta(half, { kcal: -50, protein_g: 0, carbs_g: 0, fat_g: -5 }), servings: 1, note: 'Half the rice off, less oil' });
assert.deepEqual(again.adjustment?.base, { ...plate, servings: 1 });
assert.equal(adjustRow(half, { ...plate, servings: 1, note: 'x' }).adjustment, null);

// Never below zero.
assert.equal(applyDelta(plate, { ...rice, carbs_g: -500 }).carbs_g, 0);

// Two servings scale both the row and what Undo restores.
const two = reserveRow(half, 2, plate);
assert.equal(two.kcal, 1160);
assert.equal(two.adjustment?.base.kcal, 1420);
assert.equal(reserveRow(row, 2, plate).kcal, 1420);

// Every time: logging the dish again gives the same numbers, at any size.
const habit = habitFrom(half.adjustment!, half);
assert.deepEqual(logValues(plate, 1, habit), half);
assert.equal(logValues(plate, 2, habit).kcal, 1160);
assert.equal(logValues(plate, 1, null).adjustment, null);

// "Ate half of it" repeats too.
const ate = adjustRow(row, { kcal: 355, protein_g: 17.5, carbs_g: 42.5, fat_g: 12.5, servings: 0.5, note: 'Ate half' });
assert.equal(logValues(plate, 1, habitFrom(ate.adjustment!, ate)).kcal, 355);

// Malformed stored values count as none.
assert.equal(toAdjustment({ note: 'x', base: { servings: 0, ...plate } }), null);
assert.equal(toHabit({ note: 'x' }), null);
console.log('ok');
