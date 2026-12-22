import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { sequelize, createSchema } from './models.js';
import { initialInsert } from './inserts.js';
import { q1, q2, q3, q4, q5, q6, q7, q8, q9, q10 } from './queries.js';
import { generate } from './generate.js';
import { bench } from './bench.js';
import { compareInsert } from './compare.js';
import { addIndexes, dropIndexes, listIndexes } from './indexes.js';

const run = (fn) => async (argv) => {
  try {
    if (argv.sql) sequelize.options.logging = console.log;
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
  .option('sql', { type: 'boolean', default: false, global: true, describe: 'Печатать SQL-запросы Sequelize' })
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
    'q9',
    '9 (ЛР4). Пациенты врача по всем его участкам — запрос для проверки JOIN',
    (y) => doctorOption(y).option('limit', { type: 'number', default: 20, describe: 'LIMIT' }),
    run((a) => q9(a.doctor, a.limit))
  )
  .command(
    'q10',
    '10 (ЛР4). Пациенты по алфавиту — сортировка всей таблицы',
    (y) => y.option('limit', { type: 'number', default: 20, describe: 'LIMIT' }),
    run((a) => q10(a.limit))
  )
  .command(
    'generate',
    'ЛР4. Пересоздать таблицы и заполнить каждую n строками (faker)',
    (y) =>
      y
        .option('n', { type: 'number', default: 1000, describe: 'Число строк в каждой таблице' })
        .option('seed', { type: 'number', default: 42, describe: 'Зерно генератора (одно зерно — одни данные)' })
        .option('chunk', { type: 'number', default: 5000, describe: 'Строк в одной вставке' }),
    run((a) => generate({ n: a.n, seed: a.seed, chunk: a.chunk }))
  )
  .command(
    'bench',
    'ЛР4. Измерить время запросов (медиана по нескольким запускам)',
    (y) =>
      y
        .option('runs', { type: 'number', default: 5, describe: 'Число замеров каждого запроса' })
        .option('warmup', { type: 'number', default: 1, describe: 'Число прогревочных запусков (не учитываются)' })
        .option('limit', { type: 'number', default: 20, describe: 'LIMIT для всех запросов-списков' })
        .option('label', { type: 'string', default: '', describe: 'Метка серии, например before или after' })
        .option('only', { type: 'string', describe: 'Измерять только запросы, в названии которых есть эта строка' })
        .option('explain', { type: 'boolean', default: false, describe: 'Сохранить планы EXPLAIN (ANALYZE) в results/' })
        .option('analyze', { type: 'boolean', default: true, describe: 'Выполнить ANALYZE перед замерами' })
        .option('verbose', { type: 'boolean', default: false, describe: 'Печатать время каждого запуска через console.time' }),
    run((a) => bench(a))
  )
  .command(
    'compare-insert',
    'ЛР4. Сравнить bulkInsert и bulkCreate (ПЕРЕСОЗДАЁТ таблицы)',
    (y) =>
      y
        .option('n', { type: 'number', default: 10000, describe: 'Число строк' })
        .option('repeats', { type: 'number', default: 3, describe: 'Число повторов' }),
    run((a) => compareInsert({ n: a.n, repeats: a.repeats }))
  )
  .command(
    'indexes <action>',
    'ЛР4. Индексы: add — создать, drop — удалить, list — показать',
    (y) => y.positional('action', { choices: ['add', 'drop', 'list'], describe: 'Действие' }),
    run(async (a) => {
      if (a.action === 'add') await addIndexes();
      else if (a.action === 'drop') await dropIndexes();
      else await listIndexes();
    })
  )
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
