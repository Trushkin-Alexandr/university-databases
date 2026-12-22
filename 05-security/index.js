import { sequelize, createSchema } from './models.js';
import { initialInsert } from './inserts.js';

try {
  await sequelize.authenticate();
  await createSchema();
  await initialInsert();
  console.log('ЛР5: таблицы в clinic_sec созданы, тестовые данные добавлены.');
} catch (error) {
  console.error('Ошибка:', error.message);
  process.exitCode = 1;
} finally {
  await sequelize.close();
}
