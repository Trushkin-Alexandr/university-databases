import { Op, fn, col } from 'sequelize';
import { doctor, district, schedule, patient_card, visit } from './models.js';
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

// 1. Адрес данного больного, дата последнего посещения поликлиники и диагноз
export async function q1(cardId) {
  title(1, 'Адрес больного, дата последнего посещения и диагноз');

  const card = await patient_card.findByPk(cardId);
  if (!card) return empty(`Карточка №${cardId} не найдена`);

  const last = await visit.findOne({
    where: { card_id: cardId },
    order: [
      ['visit_date', 'DESC'],
      ['visit_time', 'DESC'],
    ],
  });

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

// 2. Фамилия и инициалы лечащего врача данного больного
export async function q2(cardId) {
  title(2, 'Лечащий врач больного');

  const card = await patient_card.findByPk(cardId, {
    include: { model: district, include: doctor },
  });
  if (!card) return empty(`Карточка №${cardId} не найдена`);

  console.table([
    {
      'Карточка №': card.card_id,
      Пациент: fullName(card),
      'Лечащий врач': initials(card.district.doctor),
    },
  ]);
}

// 3. Номер кабинета, дни и часы приёма данного врача
export async function q3(doctorId) {
  title(3, 'Кабинет, дни и часы приёма врача');

  const doc = await doctor.findByPk(doctorId);
  if (!doc) return empty(`Врач №${doctorId} не найден`);

  const rows = await schedule.findAll({ where: { doctor_id: doctorId } });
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

// 4. Больные, находящиеся в данный момент на лечении у данного врача
export async function q4(doctorId) {
  title(4, 'Больные на лечении у врача (больничный не истёк)');

  const doc = await doctor.findByPk(doctorId);
  if (!doc) return empty(`Врач №${doctorId} не найден`);

  const today = toDate(new Date());
  const rows = await visit.findAll({
    where: {
      doctor_id: doctorId,
      sick_leave: true,
      sick_leave_start_date: { [Op.lte]: today },
      [Op.or]: [{ sick_leave_end_date: null }, { sick_leave_end_date: { [Op.gte]: today } }],
    },
    include: patient_card,
    order: [['sick_leave_end_date', 'ASC']],
  });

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

// 5. Назначения врачей при указанном заболевании
export async function q5(diagnosis) {
  title(5, `Назначения врачей при заболевании «${diagnosis}»`);

  const rows = await visit.findAll({
    where: { preliminary_diagnosis: { [Op.iLike]: diagnosis } },
    include: [doctor, patient_card],
    order: [
      ['visit_date', 'DESC'],
      ['visit_time', 'DESC'],
    ],
  });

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

// 6. Кто работает в данный момент в указанном кабинете
//    День недели и время по умолчанию — текущие.
export async function q6(room, day, time) {
  const now = new Date();
  day = day ?? DAYS[now.getDay()];
  time = time ?? toTime(now);
  if (time.length === 5) time += ':00';

  title(6, `Кто работает в кабинете ${room} (${day}, ${shortTime(time)})`);

  const rows = await schedule.findAll({
    where: {
      room_number: room,
      day,
      time: { [Op.lte]: time },
      end_time: { [Op.gt]: time },
    },
    include: doctor,
  });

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

// 7. Сколько раз за прошедший месяц обращался в поликлинику указанный больной
export async function q7(cardId) {
  title(7, 'Количество обращений больного за прошедший месяц');

  const card = await patient_card.findByPk(cardId);
  if (!card) return empty(`Карточка №${cardId} не найдена`);

  const from = monthAgo();
  const to = toDate(new Date());
  const count = await visit.count({
    where: { card_id: cardId, visit_date: { [Op.between]: [from, to] } },
  });

  console.table([
    {
      Пациент: fullName(card),
      Период: `${from} — ${to}`,
      'Количество обращений': count,
    },
  ]);
}

// 8. Какое количество больных обслужил за прошедший месяц каждый из врачей
export async function q8() {
  title(8, 'Количество больных, обслуженных каждым врачом за прошедший месяц');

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
    raw: true,
  });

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
