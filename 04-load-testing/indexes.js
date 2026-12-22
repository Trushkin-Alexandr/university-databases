import { fn, col, QueryTypes } from 'sequelize';
import { sequelize } from './models.js';

export const INDEXES = [
  { table: 'visit', name: 'idx_visit_date', fields: ['visit_date'] },
  {
    table: 'visit',
    name: 'idx_visit_diag_date',
    fields: [
      fn('lower', col('preliminary_diagnosis')),
      { name: 'visit_date', order: 'DESC' },
      { name: 'visit_time', order: 'DESC' },
    ],
  },
  {
    table: 'visit',
    name: 'idx_visit_sick',
    fields: ['doctor_id', 'sick_leave_end_date'],
    where: { sick_leave: true },
  },
  { table: 'patient_card', name: 'idx_patient_name', fields: ['last_name', 'first_name'] },
  { table: 'patient_card', name: 'idx_patient_district', fields: ['district_id'] },
  { table: 'district', name: 'idx_district_doctor', fields: ['doctor_id'] },
  { table: 'doctor', name: 'idx_doctor_dismissed', fields: ['is_dismissed'] },
];

export async function addIndexes() {
  const qi = sequelize.getQueryInterface();
  let failed = 0;
  for (const { table, name, fields, where } of INDEXES) {
    try {
      console.time(`Создание ${name}`);
      await qi.addIndex(table, { name, fields, where });
      console.timeEnd(`Создание ${name}`);
    } catch (e) {
      failed++;
      console.error(`Не удалось создать ${name}: ${e.message}`);
    }
  }
  await sequelize.query('ANALYZE');
  console.log('ANALYZE выполнен.');
  if (failed) process.exitCode = 1;
}

export async function dropIndexes() {
  const qi = sequelize.getQueryInterface();
  for (const { table, name } of INDEXES) {
    await qi.removeIndex(table, name);
    console.log(`Удалён ${name}`);
  }
  await sequelize.query('ANALYZE');
  console.log('ANALYZE выполнен.');
}

export async function listIndexes() {
  const rows = await sequelize.query(
    `SELECT tablename AS "Таблица", indexname AS "Индекс",
            pg_size_pretty(pg_relation_size(quote_ident(indexname)::regclass)) AS "Размер"
       FROM pg_indexes
      WHERE schemaname = 'public'
        AND tablename IN ('doctor', 'district', 'schedule', 'patient_card', 'visit')
      ORDER BY tablename, indexname`,
    { type: QueryTypes.SELECT }
  );
  console.table(rows);
}
