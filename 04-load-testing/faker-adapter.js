import * as F from '@faker-js/faker';

const faker = F.fakerRU ?? F.faker;

const MIDDLE_FALLBACK = {
  male: ['Петрович', 'Сергеевич', 'Андреевич', 'Викторович', 'Николаевич', 'Алексеевич', 'Олегович', 'Игоревич'],
  female: ['Игоревна', 'Андреевна', 'Николаевна', 'Ильинична', 'Дмитриевна', 'Сергеевна', 'Олеговна', 'Викторовна'],
};
const STREET_FALLBACK = ['ул. Лесная', 'ул. Садовая', 'пр. Мира', 'ул. Полевая', 'ул. Школьная', 'ул. Центральная'];

function safe(label, get, fallback) {
  let ok = true;
  return (...args) => {
    if (ok) {
      try {
        const v = get(...args);
        if (v) return v;
      } catch {
      }
      ok = false;
      console.warn(`faker: «${label}» недоступен, используется запасной вариант`);
    }
    return fallback(...args);
  };
}

export function makeFk(seed = 42) {
  faker.seed(seed);
  let k = 0;
  return {
    lastName: (sex) => faker.person.lastName(sex),
    firstName: (sex) => faker.person.firstName(sex),
    middleName: safe(
      'person.middleName',
      (sex) => faker.person.middleName(sex),
      (sex) => MIDDLE_FALLBACK[sex][k++ % 8]
    ),
    street: safe(
      'location.street',
      () => faker.location.street(),
      () => STREET_FALLBACK[k++ % STREET_FALLBACK.length]
    ),
  };
}
