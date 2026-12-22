import { Op, fn, col, literal } from 'sequelize';
import { sequelize, doctor, district, schedule, patient_card, visit } from './models.js';
import {
  DAYS,
  toDate,
  toTime,
  monthAgo,
  dayIndex,
  shortTime,
  initials,
  fullName,
} from './utils.js';

const title = (n, text) => console.log(`\n=== Запрос ${n}. ${text} ===`);
const empty = (text) => console.log(text);

export async function getQ1(cardId) {
  const card = await patient_card.findByPk(cardId);
  if (!card) return null;

  const last = await visit.findOne({
    where: { card_id: cardId },
    order: [
      ['visit_date', 'DESC'],
      ['visit_time', 'DESC'],
    ],
  });
  return { card, last };
}

export async function getQ2(cardId) {
  return patient_card.findByPk(cardId, {
    include: { model: district, include: doctor },
  });
}

export async function getQ3(doctorId, { limit, sortInDb = false } = {}) {
  const doc = await doctor.findByPk(doctorId);
  if (!doc) return null;

  const rows = await schedule.findAll({
    where: { doctor_id: doctorId },
    order: sortInDb
      ? [
          ['day', 'ASC'],
          ['time', 'ASC'],
        ]
      : undefined,
    limit,
  });
  return { doc, rows };
}

export async function getQ4(doctorId, { limit, sortInDb = true } = {}) {
  const doc = await doctor.findByPk(doctorId);
  if (!doc) return null;

  const today = toDate(new Date());
  const rows = await visit.findAll({
    where: {
      doctor_id: doctorId,
      sick_leave: true,
      sick_leave_start_date: { [Op.lte]: today },
      [Op.or]: [{ sick_leave_end_date: null }, { sick_leave_end_date: { [Op.gte]: today } }],
    },
    include: patient_card,
    order: sortInDb ? [['sick_leave_end_date', 'ASC']] : undefined,
    limit,
  });
  return { doc, today, rows };
}

export async function getQ5(diagnosis, { limit, sortInDb = true, lowerMode = false } = {}) {
  const cond = lowerMode
    ? { [Op.and]: [literal(`lower("visit"."preliminary_diagnosis") = lower(${sequelize.escape(diagnosis)})`)] }
    : { preliminary_diagnosis: { [Op.iLike]: diagnosis } };

  return visit.findAll({
    where: cond,
    include: [doctor, patient_card],
    order: sortInDb
      ? [
          ['visit_date', 'DESC'],
          ['visit_time', 'DESC'],
        ]
      : undefined,
    limit,
  });
}

export async function getQ6(room, day, time, { limit } = {}) {
  return schedule.findAll({
    where: {
      room_number: room,
      day,
      time: { [Op.lte]: time },
      end_time: { [Op.gt]: time },
    },
    include: doctor,
    limit,
  });
}

export async function getQ7(cardId) {
  const card = await patient_card.findByPk(cardId);
  if (!card) return null;

  const from = monthAgo();
  const to = toDate(new Date());
  const count = await visit.count({
    where: { card_id: cardId, visit_date: { [Op.between]: [from, to] } },
  });
  return { card, from, to, count };
}

export async function getQ8({ limit, sortInDb = false } = {}) {
  const from = monthAgo();
  const to = toDate(new Date());

  const rows = await doctor.findAll({
    attributes: [
      'doctor_id',
      'last_name',
      'first_name',
      'middle_name',
      [fn('COUNT', fn('DISTINCT', col('visits.card_id'))), 'patient_count'],
    ],
    include: [
      {
        model: visit,
        attributes: [],
        required: false,
        where: { visit_date: { [Op.between]: [from, to] } },
      },
    ],
    where: { is_dismissed: false },
    group: ['doctor.doctor_id'],
    order: sortInDb
      ? [
          [literal('"patient_count"'), 'DESC'],
          ['last_name', 'ASC'],
        ]
      : undefined,
    limit,
    subQuery: false,
    raw: true,
  });
  return { from, to, rows };
}

export async function getQ9(doctorId, { limit, sortInDb = true } = {}) {
  return patient_card.findAll({
    include: [
      {
        model: district,
        required: true,
        where: { doctor_id: doctorId },
        include: [{ model: doctor, required: true }],
      },
    ],
    order: sortInDb
      ? [
          ['last_name', 'ASC'],
          ['first_name', 'ASC'],
        ]
      : undefined,
    limit,
  });
}

export async function getQ10({ limit, sortInDb = true } = {}) {
  return patient_card.findAll({
    order: sortInDb
      ? [
          ['last_name', 'ASC'],
          ['first_name', 'ASC'],
        ]
      : undefined,
    limit,
  });
}

export async function getQ11({ limit, sortInDb = true } = {}) {
  return visit.findAll({
    order: sortInDb
      ? [
          ['visit_date', 'DESC'],
          ['visit_time', 'DESC'],
        ]
      : undefined,
    limit,
  });
}

export async function q1(cardId) {
  title(1, 'Адрес больного, дата последнего посещения и диагноз');

  const r = await getQ1(cardId);
  if (!r) return empty(`Карточка №${cardId} не найдена`);
  const { card, last } = r;

  console.table([
    {
      'Карточка №': card.card_id,
      Пациент: fullName(card),
      Адрес: card.home_address,
      'Дата последнего посещения': last ? last.visit_date : 'посещений не было',
      Диагноз: last ? last.preliminary_diagnosis : '—',
    },
  ]);
}

export async function q2(cardId) {
  title(2, 'Лечащий врач больного');

  const card = await getQ2(cardId);
  if (!card) return empty(`Карточка №${cardId} не найдена`);

  console.table([
    {
      'Карточка №': card.card_id,
      Пациент: fullName(card),
      'Лечащий врач': initials(card.district.doctor),
    },
  ]);
}

export async function q3(doctorId) {
  title(3, 'Кабинет, дни и часы приёма врача');

  const r = await getQ3(doctorId);
  if (!r) return empty(`Врач №${doctorId} не найден`);
  const { doc, rows } = r;

  rows.sort(
    (a, b) => dayIndex(a.day) - dayIndex(b.day) || String(a.time).localeCompare(String(b.time))
  );

  if (rows.length === 0) return empty(`У врача ${initials(doc)} нет расписания`);

  console.table(
    rows.map((r) => ({
      Врач: initials(doc),
      Кабинет: r.room_number,
      День: r.day,
      Начало: shortTime(r.time),
      Конец: shortTime(r.end_time),
    }))
  );
}

export async function q4(doctorId) {
  title(4, 'Больные на лечении у врача (больничный не истёк)');

  const r = await getQ4(doctorId);
  if (!r) return empty(`Врач №${doctorId} не найден`);
  const { doc, today, rows } = r;

  if (rows.length === 0) {
    return empty(`У врача ${initials(doc)} сейчас нет больных на больничном`);
  }

  console.log(`Врач: ${initials(doc)}, на дату ${today}`);
  console.table(
    rows.map((r) => ({
      Пациент: fullName(r.patient_card),
      'Больничный с': r.sick_leave_start_date,
      'Больничный по': r.sick_leave_end_date ?? 'не закрыт',
    }))
  );
}

export async function q5(diagnosis) {
  title(5, `Назначения врачей при заболевании «${diagnosis}»`);

  const rows = await getQ5(diagnosis);

  if (rows.length === 0) return empty('Посещений с таким диагнозом не найдено');

  console.table(
    rows.map((r) => ({
      Дата: r.visit_date,
      Врач: initials(r.doctor),
      Пациент: fullName(r.patient_card),
      Диагноз: r.preliminary_diagnosis,
      Назначения: r.prescriptions,
    }))
  );
}

export async function q6(room, day, time) {
  const now = new Date();
  day = day ?? DAYS[now.getDay()];
  time = time ?? toTime(now);
  if (time.length === 5) time += ':00';

  title(6, `Кто работает в кабинете ${room} (${day}, ${shortTime(time)})`);

  const rows = await getQ6(room, day, time);

  if (rows.length === 0) {
    return empty(`В кабинете ${room} в указанное время никто не принимает`);
  }

  console.table(
    rows.map((r) => ({
      Врач: initials(r.doctor),
      Кабинет: r.room_number,
      День: r.day,
      Начало: shortTime(r.time),
      Конец: shortTime(r.end_time),
    }))
  );
}

export async function q7(cardId) {
  title(7, 'Количество обращений больного за прошедший месяц');

  const r = await getQ7(cardId);
  if (!r) return empty(`Карточка №${cardId} не найдена`);
  const { card, from, to, count } = r;

  console.table([
    {
      Пациент: fullName(card),
      Период: `${from} — ${to}`,
      'Количество обращений': count,
    },
  ]);
}

export async function q8() {
  title(8, 'Количество больных, обслуженных каждым врачом за прошедший месяц');

  const { from, to, rows } = await getQ8();

  rows.sort(
    (a, b) => Number(b.patient_count) - Number(a.patient_count) || a.last_name.localeCompare(b.last_name)
  );

  console.log(`Период: ${from} — ${to}`);
  console.table(
    rows.map((r) => ({
      Врач: initials(r),
      'Количество больных': Number(r.patient_count),
    }))
  );
}

export async function q9(doctorId, limit = 20) {
  title(9, `Пациенты врача №${doctorId} (первые ${limit} по алфавиту)`);

  const rows = await getQ9(doctorId, { limit });
  if (rows.length === 0) return empty(`У врача №${doctorId} нет пациентов`);

  console.table(
    rows.map((r) => ({
      Пациент: fullName(r),
      Участок: r.district_id,
      Врач: initials(r.district.doctor),
    }))
  );
}

export async function q10(limit = 20) {
  title(10, `Пациенты по алфавиту (первые ${limit})`);

  const rows = await getQ10({ limit });
  if (rows.length === 0) return empty('В таблице нет пациентов');

  console.table(rows.map((r) => ({ 'Карточка №': r.card_id, Пациент: fullName(r) })));
}
