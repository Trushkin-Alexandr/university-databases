import { Router } from 'express';
import { sequelize, doctor, district } from './models.js';

export const vulnRouter = Router();

const handler = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// 5. Назначения врачей при указанном заболевании (строковый параметр)
vulnRouter.get('/q5', handler(async (req, res) => {
  const diagnosis = req.query.diagnosis ?? 'ОРВИ';
  const sql = `
    SELECT v.visit_date, v.preliminary_diagnosis, v.prescriptions,
           d.last_name AS doctor_last_name, p.last_name AS patient_last_name
    FROM visit v
    JOIN doctor d ON d.doctor_id = v.doctor_id
    JOIN patient_card p ON p.card_id = v.card_id
    WHERE v.preliminary_diagnosis ILIKE '${diagnosis}'
  `;
  const rows = await sequelize.query(sql, { raw: true, plain: false, type: sequelize.QueryTypes.SELECT });
  res.json(rows);
}));

// 6. Кто работает в указанном кабинете (число + две строки)
vulnRouter.get('/q6', handler(async (req, res) => {
  const room = req.query.room ?? '101';
  const day = req.query.day ?? 'Понедельник';
  const time = req.query.time ?? '09:30:00';
  const sql = `
    SELECT s.room_number, s.day, s.time, s.end_time, d.last_name AS doctor_last_name
    FROM schedule s
    JOIN doctor d ON d.doctor_id = s.doctor_id
    WHERE s.room_number = ${room}
      AND s.day = '${day}'
      AND s.time <= '${time}' AND s.end_time > '${time}'
  `;
  const rows = await sequelize.query(sql, { raw: true, plain: false, type: sequelize.QueryTypes.SELECT });
  res.json(rows);
}));

// 7. Сколько раз обращался больной за месяц (число, слепой тип — в ответе только count)
vulnRouter.get('/q7', handler(async (req, res) => {
  const cardId = req.query.card ?? '1';
  const sql = `
    SELECT COUNT(*) AS count
    FROM visit
    WHERE card_id = ${cardId}
      AND visit_date BETWEEN (CURRENT_DATE - INTERVAL '1 month') AND CURRENT_DATE
  `;
  const rows = await sequelize.query(sql, { raw: true, plain: false, type: sequelize.QueryTypes.SELECT });
  res.json(rows[0]);
}));


// 1) Сохранение шаблона поиска
vulnRouter.get('/search-save', handler(async (req, res) => {
  const text = String(req.query.text ?? 'ОРВИ');
  await sequelize.query(
    `CREATE TABLE IF NOT EXISTS search_history (
       id SERIAL PRIMARY KEY,
       text TEXT NOT NULL,
       created_at TIMESTAMPTZ DEFAULT NOW()
     )`
  );
  await sequelize.query(
    `INSERT INTO search_history (text) VALUES ($1)`,
    { bind: [text], type: sequelize.QueryTypes.INSERT }
  );
  res.json({ saved: text });
}));

// 2) Поиск по последнему сохранённому шаблону
vulnRouter.get('/search-run', handler(async (req, res) => {
  const [row] = await sequelize.query(
    `SELECT text FROM search_history ORDER BY id DESC LIMIT 1`,
    { type: sequelize.QueryTypes.SELECT }
  );
  if (!row) return res.status(404).json({ error: 'нет сохранённого шаблона' });

  const sql = `
    SELECT v.visit_id, v.preliminary_diagnosis, v.prescriptions
    FROM visit v
    WHERE v.preliminary_diagnosis ILIKE '%${row.text}%'
  `;
  const rows = await sequelize.query(sql, { type: sequelize.QueryTypes.SELECT });
  res.json({ pattern: row.text, count: rows.length, rows });
}));

// Увольнение врача (нарушение контроля доступа, не SQL-инъекция)
vulnRouter.get('/doctor-dismiss', handler(async (req, res) => {
  const role = String(req.query.role ?? 'registrar');
  if (role !== 'head') {
    return res.status(403).json({ error: 'Увольнять врача может только заведующий поликлиникой' });
  }

  const isInt = (v) => /^\d+$/.test(String(v ?? ''));
  if (!isInt(req.query.doctor) || !isInt(req.query.to)) {
    return res.status(400).json({ error: 'Параметры doctor и to должны быть целыми числами' });
  }
  const doctorId = Number(req.query.doctor);
  const toId = Number(req.query.to);
  if (doctorId === toId) {
    return res.status(400).json({ error: 'Участки нельзя передать тому же врачу' });
  }

  const [from, to] = await Promise.all([doctor.findByPk(doctorId), doctor.findByPk(toId)]);
  if (!from) return res.status(404).json({ error: `Врач №${doctorId} не найден` });
  if (!to || to.is_dismissed) return res.status(404).json({ error: `Врач №${toId} не найден` });

  if (!from.is_dismissed) {
    await sequelize.transaction(async (transaction) => {
      await district.update({ doctor_id: toId }, { where: { doctor_id: doctorId }, transaction });
      await from.update({ is_dismissed: true }, { transaction });
    });
  }

  res.json({ dismissed: doctorId, districts_transferred_to: toId });
}));