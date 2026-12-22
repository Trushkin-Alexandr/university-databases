import { offsetDate } from './utils.js';

const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const CATEGORIES = ['Высшая', 'Первая', 'Вторая'];

export const DIAGNOSES = [
  'ОРВИ', 'Грипп', 'Мигрень', 'Фарингит', 'Артериальная гипертензия',
  'Люмбалгия', 'Артралгия', 'Бронхит', 'Гастрит', 'Здоров',
  'Мышечное перенапряжение', 'Ангина', 'Сахарный диабет', 'Остеохондроз', 'Аллергический ринит',
  'Пневмония', 'Тонзиллит', 'Гайморит', 'Отит', 'Конъюнктивит',
  'Дерматит', 'Ушиб', 'Растяжение связок', 'Анемия', 'Гипотиреоз',
  'Язвенная болезнь', 'Холецистит', 'Цистит', 'Невралгия', 'Астения',
];
const COMPLAINTS = [
  'Кашель, насморк', 'Головная боль', 'Боль в горле', 'Боль в спине',
  'Слабость, температура', 'Повышенное давление', 'Боль в колене', 'Жалоб нет',
];
const PRESCRIPTIONS = [
  'Покой, обильное питьё', 'Контроль давления', 'Полоскание горла',
  'Ограничение нагрузки', 'Наблюдение', 'Осмотр в динамике',
];

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pad2 = (x) => String(x).padStart(2, '0');
const hhmm = (minutes) => `${pad2(Math.floor(minutes / 60))}:${pad2(minutes % 60)}:00`;

export function buildGenerators({ n, fk, seed = 42, chunk = 5000, skew = 2 }) {
  const rng = mulberry32(seed);
  const skewedId = () => 1 + Math.floor(n * rng() ** skew);
  const pick = (arr) => arr[Math.floor(rng() * arr.length)];

  const districtDoctor = new Int32Array(n + 1);

  function* chunks(makeRow) {
    let buf = [];
    for (let i = 1; i <= n; i++) {
      buf.push(makeRow(i));
      if (buf.length === chunk) {
        yield buf;
        buf = [];
      }
    }
    if (buf.length) yield buf;
  }

  function* doctors() {
    yield* chunks(() => {
      const sex = rng() < 0.5 ? 'male' : 'female';
      const ageDays = Math.floor((28 + rng() * 40) * 365);
      const expDays = Math.floor(rng() * (ageDays - 23 * 365));
      return {
        last_name: fk.lastName(sex),
        first_name: fk.firstName(sex),
        middle_name: fk.middleName(sex),
        category: pick(CATEGORIES),
        work_experience_start_date: offsetDate(-expDays),
        birth_date: offsetDate(-ageDays),
        is_dismissed: rng() < 0.05,
      };
    });
  }

  function* districts() {
    yield* chunks((i) => {
      const d = skewedId();
      districtDoctor[i] = d;
      return { doctor_id: d };
    });
  }

  function* schedules() {
    const perDoctor = new Int32Array(n + 1);
    const perSlot = [];
    yield* chunks((i) => {
      const d = districtDoctor[i];
      const r = ++perDoctor[d];
      perSlot[r] = (perSlot[r] ?? 0) + 1;
      const start = 6 * 60 + Math.floor(r / 7);
      const end = start + 30;
      if (end >= 24 * 60) {
        throw new Error('У одного врача слишком много участков: расписание не помещается в сутки. Уменьшите n или skew.');
      }
      return {
        doctor_id: d,
        district_id: i,
        day: DAY_NAMES[r % 7],
        time: hhmm(start),
        end_time: hhmm(end),
        room_number: perSlot[r],
      };
    });
  }

  function* patients() {
    yield* chunks((i) => {
      const sex = rng() < 0.5 ? 'male' : 'female';
      return {
        district_id: skewedId(),
        last_name: fk.lastName(sex),
        first_name: fk.firstName(sex),
        middle_name: fk.middleName(sex),
        home_address: `${fk.street()}, д. ${1 + Math.floor(rng() * 150)}, кв. ${1 + Math.floor(rng() * 200)}`,
        gender: sex === 'male' ? 'Мужской' : 'Женский',
        birth_date: offsetDate(-Math.floor(rng() * 95 * 365)),
        insurance_number: 'POL' + String(i).padStart(9, '0'),
        card_created_at: offsetDate(-Math.floor(rng() * 1800)),
      };
    });
  }

  function* visits() {
    const span = Math.max(1095, Math.ceil(n / 900));
    const dates = Array.from({ length: span }, (_, d) => offsetDate(-d));
    yield* chunks((g) => {
      const day = g % span;
      const minute = 8 * 60 + Math.floor(g / span);
      if (minute >= 24 * 60) throw new Error('Не помещаются визиты в сутки: уменьшите n.');
      const onLeave = rng() < 0.15;
      const openEnded = rng() < 0.01;
      const len = 3 + Math.floor(rng() * 12);
      return {
        card_id: skewedId(),
        doctor_id: skewedId(),
        visit_date: dates[day],
        visit_time: hhmm(minute),
        complaints: pick(COMPLAINTS),
        preliminary_diagnosis: DIAGNOSES[Math.floor(DIAGNOSES.length * rng() ** 2)],
        prescriptions: pick(PRESCRIPTIONS),
        sick_leave: onLeave,
        sick_leave_start_date: onLeave ? dates[day] : null,
        sick_leave_end_date: onLeave && !openEnded ? offsetDate(len - day) : null,
      };
    });
  }

  return { doctors, districts, schedules, patients, visits };
}
