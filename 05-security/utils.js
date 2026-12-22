export const DAYS = [
  'Воскресенье',
  'Понедельник',
  'Вторник',
  'Среда',
  'Четверг',
  'Пятница',
  'Суббота',
];

const pad = (n) => String(n).padStart(2, '0');

// Date -> 'YYYY-MM-DD'
export const toDate = (d) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Date -> 'HH:MM:SS'
export const toTime = (d) =>
  `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;

// Дата, смещённая от сегодняшней на n дней
export function offsetDate(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toDate(d);
}

// Дата ровно месяц назад
export function monthAgo() {
  const d = new Date();
  const day = d.getDate();
  d.setMonth(d.getMonth() - 1);
  if (d.getDate() !== day) d.setDate(0);
  return toDate(d);
}

// Понедельник = 0, ..., Воскресенье = 6
export const dayIndex = (name) => (DAYS.indexOf(name) + 6) % 7;

// 'HH:MM:SS' -> 'HH:MM'
export const shortTime = (t) => String(t).slice(0, 5);

// Иванов А.П.
export const initials = (p) =>
  `${p.last_name} ${p.first_name[0]}.${p.middle_name ? p.middle_name[0] + '.' : ''}`;

// Иванов Алексей Петрович
export const fullName = (p) =>
  [p.last_name, p.first_name, p.middle_name].filter(Boolean).join(' ');
