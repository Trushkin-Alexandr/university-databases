import { sequelize, doctor, district, schedule, patient_card, visit } from './models.js';
import { offsetDate } from './utils.js';


export async function initialInsert() {
  await sequelize.transaction(async (transaction) => {
    const opts = { transaction, validate: true, returning: true };

    const d = await doctor.bulkCreate(
      [
        { last_name: 'Иванов', first_name: 'Алексей', middle_name: 'Петрович', category: 'Высшая', work_experience_start_date: '2002-03-12', birth_date: '1980-04-15' },
        { last_name: 'Смирнова', first_name: 'Елена', middle_name: 'Игоревна', category: 'Первая', work_experience_start_date: '2007-09-01', birth_date: '1985-07-22' },
        { last_name: 'Петров', first_name: 'Дмитрий', middle_name: 'Сергеевич', category: 'Высшая', work_experience_start_date: '1997-06-10', birth_date: '1975-11-03' },
        { last_name: 'Кузнецова', first_name: 'Мария', middle_name: 'Андреевна', category: 'Вторая', work_experience_start_date: '2012-02-14', birth_date: '1990-01-19' },
        { last_name: 'Соколов', first_name: 'Андрей', middle_name: 'Викторович', category: 'Первая', work_experience_start_date: '2004-11-20', birth_date: '1982-09-08' },
        { last_name: 'Морозова', first_name: 'Ольга', middle_name: 'Николаевна', category: 'Высшая', work_experience_start_date: '1992-05-05', birth_date: '1970-12-27' },
        { last_name: 'Волков', first_name: 'Игорь', middle_name: 'Алексеевич', category: 'Вторая', work_experience_start_date: '2014-08-01', birth_date: '1992-06-14' },
      ],
      opts
    );

    const districtOwners = [0, 1, 2, 3, 4, 5, 6, 0];
    const dis = await district.bulkCreate(
      districtOwners.map((i) => ({ doctor_id: d[i].doctor_id })),
      opts
    );

    // [индекс врача, индекс участка, день, начало, конец, кабинет]
    const scheduleRows = [
      [0, 0, 'Понедельник', '09:00', '10:00', 101],
      [0, 7, 'Среда', '14:00', '16:00', 101],
      [1, 1, 'Понедельник', '10:00', '11:00', 102],
      [2, 2, 'Вторник', '09:00', '10:00', 103],
      [3, 3, 'Вторник', '10:00', '11:00', 104],
      [4, 4, 'Среда', '09:00', '10:00', 105],
      [5, 5, 'Четверг', '11:00', '12:00', 106],
      [6, 6, 'Пятница', '12:00', '13:00', 107],
    ];
    await schedule.bulkCreate(
      scheduleRows.map(([di, si, day, time, end_time, room_number]) => ({
        doctor_id: d[di].doctor_id,
        district_id: dis[si].district_id,
        day,
        time,
        end_time,
        room_number,
      })),
      opts
    );

    // [индекс участка, фамилия, имя, отчество, адрес, пол, дата рождения, полис, карточка создана]
    const patientRows = [
      [0, 'Сидоров', 'Павел', 'Олегович', 'ул. Лесная, д. 12', 'Мужской', '1995-02-10', 'POL100001', '2024-01-15'],
      [1, 'Фёдорова', 'Анна', 'Ильинична', 'ул. Садовая, д. 8', 'Женский', '1988-06-21', 'POL100002', '2024-02-20'],
      [2, 'Никитин', 'Сергей', 'Павлович', 'пр. Мира, д. 31', 'Мужской', '1972-10-05', 'POL100003', '2023-11-02'],
      [3, 'Орлова', 'Екатерина', 'Дмитриевна', 'ул. Полевая, д. 4', 'Женский', '2001-03-17', 'POL100004', '2025-01-10'],
      [4, 'Зайцев', 'Михаил', 'Романович', 'ул. Школьная, д. 19', 'Мужской', '1965-12-30', 'POL100005', '2022-08-12'],
      [5, 'Павлова', 'Ирина', 'Васильевна', 'ул. Центральная, д. 7', 'Женский', '1993-09-14', 'POL100006', '2024-06-05'],
      [6, 'Егоров', 'Николай', 'Фёдорович', 'ул. Молодёжная, д. 25', 'Мужской', '1958-04-02', 'POL100007', '2021-04-18'],
      [0, 'Белова', 'Дарья', 'Андреевна', 'ул. Лесная, д. 15', 'Женский', '1998-05-14', 'POL100008', offsetDate(-1)],
      [5, 'Громов', 'Артём', 'Ильич', 'ул. Центральная, д. 10', 'Мужской', '1987-08-23', 'POL100009', offsetDate(-2)],
    ];
    const p = await patient_card.bulkCreate(
      patientRows.map(
        ([si, last_name, first_name, middle_name, home_address, gender, birth_date, insurance_number, card_created_at]) => ({
          district_id: dis[si].district_id,
          last_name,
          first_name,
          middle_name,
          home_address,
          gender,
          birth_date,
          insurance_number,
          card_created_at,
        })
      ),
      opts
    );

    // [индекс пациента, индекс врача, смещение даты в днях, время, жалобы, диагноз, назначения,
    //  больничный: null или [смещение начала, смещение конца]]
    const visitRows = [
      [0, 0, -45, '09:00', 'Жалоб нет, плановый осмотр', 'Здоров', 'Рекомендации по режиму', null],
      [0, 0, -25, '09:00', 'Боль в пояснице', 'Люмбалгия', 'Покой, НПВС по схеме', null],
      [0, 0, -10, '09:00', 'Кашель, насморк', 'ОРВИ', 'Покой, обильное питьё', [-10, 4]],
      [1, 1, -20, '10:00', 'Головная боль', 'Мигрень', 'Наблюдение, назначенное лечение', null],
      [2, 2, -5, '09:00', 'Повышенное давление', 'Артериальная гипертензия', 'Контроль давления', null],
      [3, 3, -8, '10:00', 'Боль в горле', 'Фарингит', 'Полоскание горла', [-8, -2]],
      [4, 4, -15, '09:00', 'Боль в спине', 'Мышечное перенапряжение', 'Ограничение нагрузки', null],
      [5, 5, -3, '11:00', 'Слабость, температура', 'ОРВИ', 'Покой, обильное питьё', [-3, 5]],
      [7, 0, -1, '09:00', 'Кашель, температура', 'ОРВИ', 'Покой, обильное питьё', [-1, 6]],
      [8, 5, -2, '11:00', 'Слабость, температура', 'ОРВИ', 'Покой, обильное питьё', [-2, 10]],
    ];
    await visit.bulkCreate(
      visitRows.map(([pi, di, shift, visit_time, complaints, preliminary_diagnosis, prescriptions, leave]) => ({
        card_id: p[pi].card_id,
        doctor_id: d[di].doctor_id,
        visit_date: offsetDate(shift),
        visit_time,
        complaints,
        preliminary_diagnosis,
        prescriptions,
        sick_leave: leave !== null,
        sick_leave_start_date: leave ? offsetDate(leave[0]) : null,
        sick_leave_end_date: leave ? offsetDate(leave[1]) : null,
      })),
      opts
    );
  });
}
