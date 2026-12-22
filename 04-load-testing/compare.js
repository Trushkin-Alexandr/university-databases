import { performance } from 'node:perf_hooks';
import { sequelize, createSchema, doctor } from './models.js';
import { buildGenerators } from './datagen.js';
import { makeFk } from './faker-adapter.js';
import { appendCsv, median } from './results.js';

export async function compareInsert({ n = 10000, repeats = 3, seed = 42 }) {
  await createSchema();
  const rows = [...buildGenerators({ n, fk: makeFk(seed), seed }).doctors()].flat();
  const qi = sequelize.getQueryInterface();

  const methods = {
    'bulkInsert': () => qi.bulkInsert('doctor', rows),
    'bulkCreate': () => doctor.bulkCreate(rows),
    'bulkCreate + validate': () => doctor.bulkCreate(rows, { validate: true }),
  };
  const names = Object.keys(methods);
  const times = Object.fromEntries(names.map((k) => [k, []]));

  for (let r = 0; r < repeats; r++) {
    for (let i = 0; i < names.length; i++) {
      const name = names[(i + r) % names.length];
      await doctor.truncate({ cascade: true, restartIdentity: true });
      const t0 = performance.now();
      await methods[name]();
      times[name].push(performance.now() - t0);
    }
  }
  await doctor.truncate({ cascade: true, restartIdentity: true });

  const table = names.map((name) => ({
    Способ: name,
    Строк: n,
    'Медиана, мс': Number(median(times[name]).toFixed(1)),
    'Все запуски, мс': times[name].map((t) => t.toFixed(0)).join(' / '),
  }));
  console.table(table);
  for (const name of names) {
    appendCsv('compare_insert.csv', ['method', 'rows', 'median_ms', 'runs'], [
      `"${name}"`, n, median(times[name]).toFixed(1), repeats,
    ]);
  }
}
