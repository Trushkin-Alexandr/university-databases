import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { sequelize, createSchema } from './models.js';
import { initialInsert } from './inserts.js';
import { q1, q2, q3, q4, q5, q6, q7, q8 } from './queries.js';

const run = (fn) => async (argv) => {
  try {
    await sequelize.authenticate();
    await fn(argv);
  } catch (error) {
    console.error('Ошибка:', error.message);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
};

const cardOption = (y) =>
  y.option('card', { type: 'number', default: 1, describe: 'Номер карточки пациента' });

const doctorOption = (y) =>
  y.option('doctor', { type: 'number', default: 1, describe: 'Номер врача (doctor_id)' });

await yargs(hideBin(process.argv))
  .scriptName('npm start --')
  .command(
    'init',
    'Пересоздать таблицы и заполнить их тестовыми данными',
    {},
    run(async () => {
      await createSchema();
      await initialInsert();
      console.log('Таблицы созданы, тестовые данные добавлены.');
    })
  )
  .command('q1', '1. Адрес больного, дата последнего посещения и диагноз', cardOption, run((a) => q1(a.card)))
  .command('q2', '2. Фамилия и инициалы лечащего врача больного', cardOption, run((a) => q2(a.card)))
  .command('q3', '3. Кабинет, дни и часы приёма врача', doctorOption, run((a) => q3(a.doctor)))
  .command('q4', '4. Больные на лечении у врача (больничный не истёк)', doctorOption, run((a) => q4(a.doctor)))
  .command(
    'q5',
    '5. Назначения врачей при указанном заболевании',
    (y) => y.option('diagnosis', { type: 'string', default: 'ОРВИ', describe: 'Диагноз' }),
    run((a) => q5(a.diagnosis))
  )
  .command(
    'q6',
    '6. Кто работает в указанном кабинете в данный момент',
    (y) =>
      y
        .option('room', { type: 'number', default: 101, describe: 'Номер кабинета' })
        .option('day', { type: 'string', describe: 'День недели (по умолчанию — сегодняшний)' })
        .option('time', { type: 'string', describe: 'Время ЧЧ:ММ (по умолчанию — текущее)' }),
    run((a) => q6(a.room, a.day, a.time))
  )
  .command('q7', '7. Количество обращений больного за прошедший месяц', cardOption, run((a) => q7(a.card)))
  .command('q8', '8. Количество больных, обслуженных каждым врачом за месяц', {}, run(() => q8()))
  .command(
    ['all', '$0'],
    'Выполнить все запросы со значениями по умолчанию',
    {},
    run(async () => {
      await q1(1);
      await q2(1);
      await q3(1);
      await q4(1);
      await q5('ОРВИ');
      await q6(101);
      await q7(1);
      await q8();
    })
  )
  .strict()
  .help()
  .parseAsync();
