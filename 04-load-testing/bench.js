import { performance } from 'node:perf_hooks';
import { appendFileSync, mkdirSync } from 'node:fs';
import { Op, fn, col, literal, QueryTypes } from 'sequelize';
import { sequelize, doctor, schedule, visit } from './models.js';
import * as Q from './queries.js';
import { toDate } from './utils.js';
import { DIAGNOSES } from './datagen.js';
import { appendCsv, median, RESULTS_DIR } from './results.js';

function addMinutes(t, minutes) {
  const [h, m, s] = String(t).split(':').map(Number);
  const total = h * 60 + m + minutes;
  const p = (x) => String(x).padStart(2, '0');
  return `${p(Math.floor(total / 60) % 24)}:${p(total % 60)}:${p(s ?? 0)}`;
}

async function pickParams() {
  const n = await doctor.count();
  const today = toDate(new Date());

  const top = await visit.findAll({
    attributes: ['doctor_id', [fn('COUNT', col('visit_id')), 'cnt']],
    where: {
      sick_leave: true,
      sick_leave_start_date: { [Op.lte]: today },
      [Op.or]: [{ sick_leave_end_date: null }, { sick_leave_end_date: { [Op.gte]: today } }],
    },
    group: ['doctor_id'],
    order: [[literal('"cnt"'), 'DESC']],
    limit: 1,
    raw: true,
  });

  const slot =
    (await schedule.findOne({ where: { doctor_id: 1 }, order: [['schedule_id', 'ASC']] })) ??
    (await schedule.findOne());

  return {
    n,
    hotCard: 1,
    typCard: Math.max(2, Math.round(n * 0.03)),
    hotDoctor: 1,
    typDoctor: Math.max(2, Math.round(n * 0.03)),
    leaveDoctor: top[0]?.doctor_id ?? 1,
    room: slot?.room_number ?? 1,
    day: slot?.day ?? 'Понедельник',
    time: slot ? addMinutes(slot.time, 10) : '09:00:00',
    common: DIAGNOSES[0],
    rare: DIAGNOSES[DIAGNOSES.length - 1],
  };
}

function buildCases(p, limit) {
  const S = { limit, sortInDb: true };
  const N = { limit, sortInDb: false };
  const SL = { ...S, lowerMode: true };
  return [
    ['q1 последний визит пациента', () => Q.getQ1(p.hotCard)],
    ['q2 лечащий врач пациента', () => Q.getQ2(p.hotCard)],
    ['q3 расписание врача [ORDER BY]', () => Q.getQ3(p.hotDoctor, S)],
    ['q3 расписание врача [без ORDER BY]', () => Q.getQ3(p.hotDoctor, N)],
    ['q4 больные врача [ORDER BY]', () => Q.getQ4(p.leaveDoctor, S)],
    ['q4 больные врача [без ORDER BY]', () => Q.getQ4(p.leaveDoctor, N)],
    ['q4 больные «горячего» врача [ORDER BY]', () => Q.getQ4(p.hotDoctor, S)],
    ['q5 ILIKE частый диагноз [ORDER BY]', () => Q.getQ5(p.common, S)],
    ['q5 ILIKE частый диагноз [без ORDER BY]', () => Q.getQ5(p.common, N)],
    ['q5 ILIKE редкий диагноз [ORDER BY]', () => Q.getQ5(p.rare, S)],
    ['q5 ILIKE редкий диагноз [без ORDER BY]', () => Q.getQ5(p.rare, N)],
    ['q5 lower() частый диагноз [ORDER BY]', () => Q.getQ5(p.common, SL)],
    ['q5 lower() редкий диагноз [ORDER BY]', () => Q.getQ5(p.rare, SL)],
    ['q6 кто в кабинете', () => Q.getQ6(p.room, p.day, p.time, { limit })],
    ['q7 обращения за месяц (загруженный пациент)', () => Q.getQ7(p.hotCard)],
    ['q7 обращения за месяц (обычный пациент)', () => Q.getQ7(p.typCard)],
    ['q8 врачи за месяц [ORDER BY]', () => Q.getQ8(S)],
    ['q8 врачи за месяц [без ORDER BY]', () => Q.getQ8(N)],
    ['q9 JOIN пациенты врача (загруженный) [ORDER BY]', () => Q.getQ9(p.hotDoctor, S)],
    ['q9 JOIN пациенты врача (загруженный) [без ORDER BY]', () => Q.getQ9(p.hotDoctor, N)],
    ['q9 JOIN пациенты врача (обычный) [ORDER BY]', () => Q.getQ9(p.typDoctor, S)],
    ['q10 сортировка пациентов по ФИО [ORDER BY]', () => Q.getQ10(S)],
    ['q10 сортировка пациентов по ФИО [без ORDER BY]', () => Q.getQ10(N)],
    ['q11 сортировка визитов по дате [ORDER BY]', () => Q.getQ11(S)],
  ];
}

async function measure(run, { runs, warmup, verbose, label }) {
  for (let i = 0; i < warmup; i++) await run();
  const times = [];
  for (let i = 0; i < runs; i++) {
    if (verbose) console.time(label);
    const t0 = performance.now();
    await run();
    times.push(performance.now() - t0);
    if (verbose) console.timeEnd(label);
  }
  return times;
}

async function explainCase(name, run, file) {
  const captured = [];
  const previous = sequelize.options.logging;
  sequelize.options.logging = (sql) => captured.push(sql);
  try {
    await run();
  } finally {
    sequelize.options.logging = previous;
  }

  const out = [`### ${name}`];
  for (const raw of captured) {
    const sql = raw.replace(/^Executing \([^)]*\):\s*/, '').replace(/;\s*$/, '');
    if (!/^SELECT/i.test(sql)) continue;
    const plan = await sequelize.query(`EXPLAIN (ANALYZE) ${sql}`, { type: QueryTypes.SELECT });
    out.push(sql, ...plan.map((r) => r['QUERY PLAN']), '');
  }
  appendFileSync(file, out.join('\n') + '\n');
}

export async function bench({ runs, warmup, limit, label, only, explain, analyze, verbose }) {
  if (analyze) {
    await sequelize.query('ANALYZE');
  }
  const p = await pickParams();
  console.log(`Записей в таблице doctor: ${p.n}. Метка: «${label}». LIMIT=${limit}, прогревов=${warmup}, замеров=${runs}.`);
  console.log(
    `Параметры: врач ${p.hotDoctor} (загруженный), ${p.typDoctor} (обычный), с больничными ${p.leaveDoctor}; ` +
      `пациент ${p.hotCard} / ${p.typCard}; кабинет ${p.room}, ${p.day}, ${p.time}; диагнозы «${p.common}» / «${p.rare}».`
  );

  const explainFile = `${RESULTS_DIR}/explain_${p.n}_${label || 'run'}.txt`;
  if (explain) mkdirSync(RESULTS_DIR, { recursive: true });

  const table = [];
  for (const [name, run] of buildCases(p, limit)) {
    if (only && !name.includes(only)) continue;
    const times = await measure(run, { runs, warmup, verbose, label: name });
    const med = median(times);
    table.push({
      Запрос: name,
      'Медиана, мс': Number(med.toFixed(3)),
      'Мин, мс': Number(Math.min(...times).toFixed(3)),
      'Макс, мс': Number(Math.max(...times).toFixed(3)),
    });
    appendCsv('bench.csv', ['n', 'label', 'case', 'median_ms', 'min_ms', 'max_ms', 'runs', 'limit'], [
      p.n, label || 'run', `"${name}"`, med.toFixed(3), Math.min(...times).toFixed(3), Math.max(...times).toFixed(3), runs, limit,
    ]);
    if (explain) await explainCase(name, run, explainFile);
  }
  console.table(table);
  console.log(`Результаты дописаны в ${RESULTS_DIR}/bench.csv${explain ? `, планы — в ${explainFile}` : ''}`);
}
