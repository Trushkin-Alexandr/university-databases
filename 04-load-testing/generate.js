import { sequelize, createSchema, doctor, district, schedule, patient_card, visit } from './models.js';
import { buildGenerators } from './datagen.js';
import { makeFk } from './faker-adapter.js';

const TABLES = [
  ['doctor', 'doctors', doctor, 'doctor_id'],
  ['district', 'districts', district, 'district_id'],
  ['schedule', 'schedules', schedule, 'schedule_id'],
  ['patient_card', 'patients', patient_card, 'card_id'],
  ['visit', 'visits', visit, 'visit_id'],
];

export async function generate({ n, seed = 42, chunk = 5000 }) {
  console.log(`Пересоздание таблиц и генерация: по ${n} строк в каждой таблице (seed=${seed}, порция=${chunk})`);
  await createSchema();

  const gen = buildGenerators({ n, fk: makeFk(seed), seed, chunk });
  const qi = sequelize.getQueryInterface();

  console.time('Всего');
  await sequelize.transaction(async (transaction) => {
    for (const [table, genName, model, pk] of TABLES) {
      console.time(table);
      let done = 0;
      for (const rows of gen[genName]()) {
        await qi.bulkInsert(table, rows, { transaction });
        done += rows.length;
        process.stdout.write(`\r${table}: ${done}/${n}`);
      }
      process.stdout.write('\n');
      console.timeEnd(table);

      const maxId = Number(await model.max(pk, { transaction }));
      if (maxId !== n) throw new Error(`${table}: ожидался максимальный ${pk} = ${n}, получен ${maxId}`);
    }
  });
  console.timeEnd('Всего');

  console.time('ANALYZE');
  await sequelize.query('ANALYZE');
  console.timeEnd('ANALYZE');
}
