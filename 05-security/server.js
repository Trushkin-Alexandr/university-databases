import express from 'express';
import { sequelize, createSchema } from './models.js';
import { safeRouter } from './routes-safe.js';
import { vulnRouter } from './routes-vuln.js';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = '127.0.0.1';

const app = express();

// Безопасные эндпоинты: /safe/q1 ... /safe/q8
app.use('/safe', safeRouter);

// Намеренно уязвимые эндпоинты: /vuln/q5, /vuln/q6, /vuln/q7 (SQL-инъекции)
// /vuln/search-save + /vuln/search-run (отложенная инъекция)
// /vuln/doctor-dismiss (нарушение контроля доступа)
app.use('/vuln', vulnRouter);

app.get('/', (req, res) => {
  res.json({ message: 'ЛР5. Эндпоинты: /safe/q1 ... /safe/q8 и /vuln/q5, /vuln/q6, /vuln/q7, /vuln/search-save, /vuln/search-run, /vuln/doctor-dismiss' });
});

await sequelize.authenticate();
app.listen(PORT, HOST, () => {
  console.log(`Сервер запущен: http://${HOST}:${PORT}`);
});