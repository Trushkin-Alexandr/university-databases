-- 1. Адрес пациента, дата последнего посещения и диагноз
SELECT
    pc.home_address,
    v.visit_date AS last_visit_date,
    v.preliminary_diagnosis
FROM patient_card pc
JOIN visit v
    ON pc.card_id = v.card_id
WHERE v.visit_date = (
    SELECT MAX(v2.visit_date)
    FROM visit v2
    WHERE v2.card_id = pc.card_id
)
ORDER BY pc.home_address;


-- 2. Фамилия, имя и отчество лечащего врача пациента
SELECT
    pc.last_name AS patient_last_name,
    pc.first_name AS patient_first_name,
    pc.middle_name AS patient_middle_name,
    d.last_name AS doctor_last_name,
    d.first_name AS doctor_first_name,
    d.middle_name AS doctor_middle_name
FROM patient_card pc
JOIN district dis
    ON pc.district_id = dis.district_id
JOIN doctor d
    ON dis.doctor_id = d.doctor_id
WHERE d.is_dismissed = FALSE
ORDER BY pc.last_name, pc.first_name;


-- 3. Номер кабинета, дни и часы приёма врачей
SELECT
    d.last_name,
    d.first_name,
    d.middle_name,
    s.room_number,
    s.day,
    s.time AS start_time,
    s.end_time
FROM doctor d
JOIN schedule s
    ON d.doctor_id = s.doctor_id
WHERE d.is_dismissed = FALSE
ORDER BY d.last_name, s.day, s.time;


-- 4. Пациенты, находящиеся на лечении у врачей
-- с действующим больничным листом
SELECT DISTINCT
    pc.last_name AS patient_last_name,
    pc.first_name AS patient_first_name,
    pc.middle_name AS patient_middle_name,
    d.last_name AS doctor_last_name,
    d.first_name AS doctor_first_name,
    v.sick_leave_start_date,
    v.sick_leave_end_date
FROM visit v
JOIN patient_card pc
    ON v.card_id = pc.card_id
JOIN doctor d
    ON v.doctor_id = d.doctor_id
WHERE v.sick_leave = TRUE
  AND v.sick_leave_start_date <= CURRENT_DATE
  AND (
      v.sick_leave_end_date IS NULL
      OR v.sick_leave_end_date >= CURRENT_DATE
  )
  AND d.is_dismissed = FALSE
ORDER BY pc.last_name, pc.first_name;


-- 5. Назначения врачей при указанном заболевании
SELECT
    d.last_name AS doctor_last_name,
    d.first_name AS doctor_first_name,
    d.middle_name AS doctor_middle_name,
    pc.last_name AS patient_last_name,
    pc.first_name AS patient_first_name,
    v.visit_date,
    v.preliminary_diagnosis,
    v.prescriptions
FROM visit v
JOIN doctor d
    ON v.doctor_id = d.doctor_id
JOIN patient_card pc
    ON v.card_id = pc.card_id
WHERE v.preliminary_diagnosis = 'ОРВИ'
ORDER BY v.visit_date DESC;


-- 6. Кто работает в указанном кабинете в заданный момент времени
SELECT
    d.last_name,
    d.first_name,
    d.middle_name,
    s.room_number,
    s.day,
    s.time AS start_time,
    s.end_time
FROM schedule s
JOIN doctor d
    ON s.doctor_id = d.doctor_id
WHERE s.room_number = 101
  AND d.is_dismissed = FALSE
  AND s.day = 'Понедельник'
  AND TIME '09:30' >= s.time
  AND TIME '09:30' < s.end_time;


-- 7. Количество посещений указанного пациента за последний месяц
SELECT
    pc.last_name,
    pc.first_name,
    pc.middle_name,
    COUNT(v.visit_id) AS visit_count
FROM patient_card pc
LEFT JOIN visit v
    ON pc.card_id = v.card_id
   AND v.visit_date >= CURRENT_DATE - INTERVAL '1 month'
   AND v.visit_date <= CURRENT_DATE
WHERE pc.last_name = 'Сидоров'
  AND pc.first_name = 'Павел'
  AND pc.middle_name = 'Олегович'
GROUP BY
    pc.card_id,
    pc.last_name,
    pc.first_name,
    pc.middle_name;


-- 8. Количество пациентов, обслуженных каждым врачом за последний месяц
SELECT
    d.doctor_id,
    d.last_name,
    d.first_name,
    d.middle_name,
    COUNT(DISTINCT v.card_id) AS patient_count
FROM doctor d
LEFT JOIN visit v
    ON d.doctor_id = v.doctor_id
   AND v.visit_date >= CURRENT_DATE - INTERVAL '1 month'
   AND v.visit_date <= CURRENT_DATE
WHERE d.is_dismissed = FALSE
GROUP BY
    d.doctor_id,
    d.last_name,
    d.first_name,
    d.middle_name
ORDER BY patient_count DESC, d.last_name;