import { appendFileSync, existsSync, mkdirSync } from 'node:fs';

export const RESULTS_DIR = 'results';

// Дописывает строку в CSV-файл в папке results/.
export function appendCsv(file, header, values) {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const path = `${RESULTS_DIR}/${file}`;
  if (!existsSync(path)) appendFileSync(path, header.join(',') + '\n');
  appendFileSync(path, values.join(',') + '\n');
}

export const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
