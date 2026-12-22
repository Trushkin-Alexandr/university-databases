import { Router } from 'express';
import { Op, fn, col } from 'sequelize';
import { doctor, district, schedule, patient_card, visit } from './models.js';
import { DAYS, toDate, toTime, monthAgo, dayIndex, shortTime, initials, fullName } from './utils.js';

export const safeRouter = Router();

const toInt = (value) => (/^\d+$/.test(String(value ?? '')) ? Number(value) : null);

const handler = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    console.error('Ошибка:', error.message);
    res.status(500).json({ error: 'Внутренняя ошибка сервера' });
  }
};

const badParam = (res, name) => res.status(400).json({ error: `Параметр ${name} должен быть целым числом` });

// 1. Адрес больного, дата последнего посещения и диагноз
safeRouter.get('/q1', handler(async (req, res) => {
  const cardId = toInt(req.query.card ?? 1);
  if (cardId === null) return badParam(res, 'card');

  const card = await patient_card.findByPk(cardId);
  if (!card) return res.status(404).json({ error: `Карточка №${cardId} не найдена` });

  const last = await visit.findOne({
    where: { card_id: cardId },
    order: [['visit_date', 'DESC'], ['visit_time', 'DESC']],
  });

  res.json({
    card_id: card.card_id,
    patient: fullName(card),
    address: card.home_address,
    last_visit_date: last ? last.visit_date : null,
    diagnosis: last ? last.preliminary_diagnosis : null,
  });
}));

// 2. Фамилия и инициалы лечащего врача больного
safeRouter.get('/q2', handler(async (req, res) => {
  const cardId = toInt(req.query.card ?? 1);
  if (cardId === null) return badParam(res, 'card');

  const card = await patient_card.findByPk(cardId, {
    include: { model: district, include: doctor },
  });
  if (!card) return res.status(404).json({ error: `Карточка №${cardId} не найдена` });

  res.json({
    card_id: card.card_id,
    patient: fullName(card),
    doctor: initials(card.district.doctor),
  });
}));

// 3. Номер кабинета, дни и часы приёма врача
safeRouter.get('/q3', handler(async (req, res) => {
  const doctorId = toInt(req.query.doctor ?? 1);
  if (doctorId === null) return badParam(res, 'doctor');

  const doc = await doctor.findByPk(doctorId);
  if (!doc) return res.status(404).json({ error: `Врач №${doctorId} не найден` });

  const rows = await schedule.findAll({ where: { doctor_id: doctorId } });
  rows.sort((a, b) => dayIndex(a.day) - dayIndex(b.day) || String(a.time).localeCompare(String(b.time)));

  res.json(
    rows.map((r) => ({
      doctor: initials(doc),
      room: r.room_number,
      day: r.day,
      start: shortTime(r.time),
      end: shortTime(r.end_time),
    }))
  );
}));

// 4. Больные на лечении у врача (больничный не истёк)
safeRouter.get('/q4', handler(async (req, res) => {
  const doctorId = toInt(req.query.doctor ?? 1);
  if (doctorId === null) return badParam(res, 'doctor');

  const doc = await doctor.findByPk(doctorId);
  if (!doc) return res.status(404).json({ error: `Врач №${doctorId} не найден` });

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

  res.json(
    rows.map((r) => ({
      doctor: initials(doc),
      patient: fullName(r.patient_card),
      sick_leave_from: r.sick_leave_start_date,
      sick_leave_to: r.sick_leave_end_date,
    }))
  );
}));

// 5. Назначения врачей при указанном заболевании
safeRouter.get('/q5', handler(async (req, res) => {
  const diagnosis = String(req.query.diagnosis ?? 'ОРВИ');

  const rows = await visit.findAll({
    where: { preliminary_diagnosis: { [Op.iLike]: diagnosis } },
    include: [doctor, patient_card],
    order: [['visit_date', 'DESC'], ['visit_time', 'DESC']],
  });

  res.json(
    rows.map((r) => ({
      date: r.visit_date,
      doctor: initials(r.doctor),
      patient: fullName(r.patient_card),
      diagnosis: r.preliminary_diagnosis,
      prescriptions: r.prescriptions,
    }))
  );
}));

// 6. Кто работает в указанном кабинете в данный момент
//    День недели и время по умолчанию — текущие.
safeRouter.get('/q6', handler(async (req, res) => {
  const room = toInt(req.query.room ?? 101);
  if (room === null) return badParam(res, 'room');

  const now = new Date();
  const day = String(req.query.day ?? DAYS[now.getDay()]);
  let time = String(req.query.time ?? toTime(now));
  if (time.length === 5) time += ':00';

  const rows = await schedule.findAll({
    where: {
      room_number: room,
      day,
      time: { [Op.lte]: time },
      end_time: { [Op.gt]: time },
    },
    include: doctor,
  });

  res.json(
    rows.map((r) => ({
      doctor: initials(r.doctor),
      room: r.room_number,
      day: r.day,
      start: shortTime(r.time),
      end: shortTime(r.end_time),
    }))
  );
}));

// 7. Сколько раз за прошедший месяц обращался в поликлинику указанный больной
safeRouter.get('/q7', handler(async (req, res) => {
  const cardId = toInt(req.query.card ?? 1);
  if (cardId === null) return badParam(res, 'card');

  const card = await patient_card.findByPk(cardId);
  if (!card) return res.status(404).json({ error: `Карточка №${cardId} не найдена` });

  const from = monthAgo();
  const to = toDate(new Date());
  const count = await visit.count({
    where: { card_id: cardId, visit_date: { [Op.between]: [from, to] } },
  });

  res.json({ patient: fullName(card), from, to, count });
}));

// 8. Сколько больных обслужил за прошедший месяц каждый врач
safeRouter.get('/q8', handler(async (req, res) => {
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

  rows.sort((a, b) => Number(b.patient_count) - Number(a.patient_count) || a.last_name.localeCompare(b.last_name));

  res.json({
    from,
    to,
    doctors: rows.map((r) => ({ doctor: initials(r), patients: Number(r.patient_count) })),
  });
}));
