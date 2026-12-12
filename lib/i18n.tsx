'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Lang } from './types';

const pl = {
  route: 'Wyznacz trasę', call: 'Zadzwoń',
  service: 'Usługa', day: 'Dzień', time: 'Godzina', you: 'Twoje dane',
  name: 'Imię', phone: 'Telefon', comment: 'Komentarz', optional: 'opcjonalnie',
  commentPh: 'np. marka i model auta, co jest do zrobienia',
  rodo: 'Wyrażam zgodę na przetwarzanie moich danych w celu realizacji rezerwacji (RODO).',
  book: 'Zarezerwuj termin', booking: 'Rezerwuję…', pick: 'Wybierz usługę, dzień i godzinę',
  closed: 'zamk.', from: 'od', min: 'min', h: 'godz.',
  seasonTag: 'Sezon',
  pickFirst: 'Wybierz usługę i dzień, żeby zobaczyć wolne godziny.',
  noSlots: 'Tego dnia nie ma już wolnych terminów. Wybierz inny dzień.', loading: 'Ładowanie…',
  partsQ: 'Części', partsShop: 'Kupuje warsztat', partsOwn: 'Mam swoje części',
  partsHint: 'Jeśli części kupuje warsztat, ich koszt dolicza się do ceny usługi.',
  myT: 'Twoja wizyta', myTs: 'Twoje wizyty', today: 'Dziś', tomorrow: 'Jutro', details: 'Szczegóły',
  byShop: 'Anulowana przez warsztat',
  doneT: 'Zarezerwowano', doneP: 'Do zobaczenia w warsztacie. Jeśli plany się zmienią, zadzwoń do nas.',
  cancelledT: 'Rezerwacja anulowana', cancelledP: 'Warsztat dostał informację. Możesz zarezerwować inny termin.',
  dService: 'Usługa', dDate: 'Termin', dName: 'Imię', dParts: 'Części', dComment: 'Komentarz',
  cancelBk: 'Anuluj rezerwację', cancelSure: 'Na pewno anulować?', yesCancel: 'Tak, anuluj', no: 'Nie',
  tooLate: 'Anulować można najpóźniej {n} godz. przed wizytą. Zadzwoń do warsztatu.',
  again: 'Zarezerwuj kolejny termin', notFound: 'Nie znaleziono rezerwacji.',
  phoneErr: 'Wpisz numer telefonu, co najmniej 9 cyfr.',
  err_slot_taken: 'Ktoś właśnie zajął tę godzinę. Wybierz inną.',
  err_time_out_of_range: 'Tej godziny nie można już zarezerwować. Wybierz inną.',
  err_closed: 'Warsztat jest wtedy zamknięty. Wybierz inną godzinę.',
  err_parts_required: 'Wybierz, kto kupuje części.',
  err_invalid_phone: 'Wpisz numer telefonu, co najmniej 9 cyfr.',
  err_invalid_name: 'Wpisz imię.',
  err_generic: 'Nie udało się zapisać. Sprawdź internet i spróbuj ponownie.',
  loginT: 'Panel warsztatu', loginP: 'Podaj e-mail, wyślemy link do logowania. Hasło nie jest potrzebne.',
  email: 'E-mail', sendLink: 'Wyślij link', sending: 'Wysyłam…', linkSent: 'Sprawdź pocztę i kliknij link w wiadomości.',
  loginErr: 'Nie udało się wysłać linku. Sprawdź adres e-mail.',
  onbT: 'Dodaj swój warsztat', onbP: 'Od razu dodamy przykładowe usługi i godziny pracy. Wszystko zmienisz później.',
  shopName: 'Nazwa warsztatu', address: 'Adres', shopPhone: 'Telefon warsztatu', slugLbl: 'Adres strony rezerwacji',
  createShop: 'Utwórz warsztat', creating: 'Tworzę…', slugTaken: 'Ten adres jest już zajęty. Wpisz inny.',
  createErr: 'Nie udało się utworzyć warsztatu. Sprawdź pola i spróbuj ponownie.',
  yourPage: 'Twoja strona rezerwacji', openPage: 'Otwórz stronę klienta', logout: 'Wyloguj',
  adminSoon: 'Kolejny krok: panel z rezerwacjami, usługami i grafikiem.',
};
type Dict = typeof pl;

const uk: Dict = {
  route: 'Прокласти маршрут', call: 'Подзвонити',
  service: 'Послуга', day: 'День', time: 'Година', you: 'Ваші дані',
  name: 'Ім’я', phone: 'Телефон', comment: 'Коментар', optional: 'необов’язково',
  commentPh: 'напр. марка і модель авто, що потрібно зробити',
  rodo: 'Погоджуюся на обробку моїх даних для запису (RODO).',
  book: 'Записатися', booking: 'Записую…', pick: 'Оберіть послугу, день і годину',
  closed: 'зачин.', from: 'від', min: 'хв', h: 'год',
  seasonTag: 'Сезон',
  pickFirst: 'Оберіть послугу й день, щоб побачити вільні години.',
  noSlots: 'Цього дня вільних годин уже немає. Оберіть інший день.', loading: 'Завантаження…',
  partsQ: 'Запчастини', partsShop: 'Купує СТО', partsOwn: 'У мене свої запчастини',
  partsHint: 'Якщо запчастини купує СТО, їхня вартість додається до ціни послуги.',
  myT: 'Ваш візит', myTs: 'Ваші візити', today: 'Сьогодні', tomorrow: 'Завтра', details: 'Деталі',
  byShop: 'Скасовано СТО',
  doneT: 'Ви записані', doneP: 'Чекаємо на вас на СТО. Якщо плани зміняться, зателефонуйте нам.',
  cancelledT: 'Запис скасовано', cancelledP: 'СТО отримало сповіщення. Можете обрати інший час.',
  dService: 'Послуга', dDate: 'Час', dName: 'Ім’я', dParts: 'Запчастини', dComment: 'Коментар',
  cancelBk: 'Скасувати запис', cancelSure: 'Точно скасувати?', yesCancel: 'Так, скасувати', no: 'Ні',
  tooLate: 'Скасувати можна не пізніше ніж за {n} год до візиту. Зателефонуйте на СТО.',
  again: 'Записатися ще раз', notFound: 'Запис не знайдено.',
  phoneErr: 'Введіть номер телефону, щонайменше 9 цифр.',
  err_slot_taken: 'Цю годину щойно зайняли. Оберіть іншу.',
  err_time_out_of_range: 'На цю годину вже не можна записатися. Оберіть іншу.',
  err_closed: 'У цей час СТО зачинене. Оберіть іншу годину.',
  err_parts_required: 'Оберіть, хто купує запчастини.',
  err_invalid_phone: 'Введіть номер телефону, щонайменше 9 цифр.',
  err_invalid_name: 'Введіть ім’я.',
  err_generic: 'Не вдалося записатися. Перевірте інтернет і спробуйте ще раз.',
  loginT: 'Панель СТО', loginP: 'Вкажіть email, ми надішлемо посилання для входу. Пароль не потрібен.',
  email: 'Email', sendLink: 'Надіслати посилання', sending: 'Надсилаю…', linkSent: 'Перевірте пошту й натисніть посилання в листі.',
  loginErr: 'Не вдалося надіслати посилання. Перевірте email.',
  onbT: 'Додайте своє СТО', onbP: 'Ми одразу додамо приклади послуг і години роботи. Усе можна змінити пізніше.',
  shopName: 'Назва СТО', address: 'Адреса', shopPhone: 'Телефон СТО', slugLbl: 'Адреса сторінки запису',
  createShop: 'Створити СТО', creating: 'Створюю…', slugTaken: 'Ця адреса вже зайнята. Введіть іншу.',
  createErr: 'Не вдалося створити СТО. Перевірте поля й спробуйте ще раз.',
  yourPage: 'Ваша сторінка запису', openPage: 'Відкрити сторінку клієнта', logout: 'Вийти',
  adminSoon: 'Наступний крок: панель із записами, послугами й графіком.',
};

const ru: Dict = {
  route: 'Проложить маршрут', call: 'Позвонить',
  service: 'Услуга', day: 'День', time: 'Время', you: 'Ваши данные',
  name: 'Имя', phone: 'Телефон', comment: 'Комментарий', optional: 'необязательно',
  commentPh: 'напр. марка и модель авто, что нужно сделать',
  rodo: 'Соглашаюсь на обработку моих данных для записи (RODO).',
  book: 'Записаться', booking: 'Записываю…', pick: 'Выберите услугу, день и время',
  closed: 'закр.', from: 'от', min: 'мин', h: 'ч',
  seasonTag: 'Сезон',
  pickFirst: 'Выберите услугу и день, чтобы увидеть свободное время.',
  noSlots: 'В этот день свободного времени уже нет. Выберите другой день.', loading: 'Загрузка…',
  partsQ: 'Запчасти', partsShop: 'Покупает СТО', partsOwn: 'У меня свои запчасти',
  partsHint: 'Если запчасти покупает СТО, их стоимость добавляется к цене услуги.',
  myT: 'Ваш визит', myTs: 'Ваши визиты', today: 'Сегодня', tomorrow: 'Завтра', details: 'Подробнее',
  byShop: 'Отменено СТО',
  doneT: 'Вы записаны', doneP: 'Ждём вас на СТО. Если планы изменятся, позвоните нам.',
  cancelledT: 'Запись отменена', cancelledP: 'СТО получило уведомление. Можете выбрать другое время.',
  dService: 'Услуга', dDate: 'Время', dName: 'Имя', dParts: 'Запчасти', dComment: 'Комментарий',
  cancelBk: 'Отменить запись', cancelSure: 'Точно отменить?', yesCancel: 'Да, отменить', no: 'Нет',
  tooLate: 'Отменить можно не позже чем за {n} ч до визита. Позвоните на СТО.',
  again: 'Записаться ещё раз', notFound: 'Запись не найдена.',
  phoneErr: 'Введите номер телефона, минимум 9 цифр.',
  err_slot_taken: 'Это время только что заняли. Выберите другое.',
  err_time_out_of_range: 'На это время уже нельзя записаться. Выберите другое.',
  err_closed: 'В это время СТО закрыто. Выберите другое время.',
  err_parts_required: 'Выберите, кто покупает запчасти.',
  err_invalid_phone: 'Введите номер телефона, минимум 9 цифр.',
  err_invalid_name: 'Введите имя.',
  err_generic: 'Не удалось записаться. Проверьте интернет и попробуйте ещё раз.',
  loginT: 'Панель СТО', loginP: 'Укажите email, мы пришлём ссылку для входа. Пароль не нужен.',
  email: 'Email', sendLink: 'Отправить ссылку', sending: 'Отправляю…', linkSent: 'Проверьте почту и нажмите ссылку в письме.',
  loginErr: 'Не удалось отправить ссылку. Проверьте email.',
  onbT: 'Добавьте своё СТО', onbP: 'Мы сразу добавим примеры услуг и часы работы. Всё можно изменить позже.',
  shopName: 'Название СТО', address: 'Адрес', shopPhone: 'Телефон СТО', slugLbl: 'Адрес страницы записи',
  createShop: 'Создать СТО', creating: 'Создаю…', slugTaken: 'Этот адрес уже занят. Введите другой.',
  createErr: 'Не удалось создать СТО. Проверьте поля и попробуйте ещё раз.',
  yourPage: 'Ваша страница записи', openPage: 'Открыть страницу клиента', logout: 'Выйти',
  adminSoon: 'Следующий шаг: панель с записями, услугами и графиком.',
};

const DICTS: Record<Lang, Dict> = { pl, uk, ru };
export type TKey = keyof Dict;
const KEY = 'zapisauto-lang';

interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (k: TKey, n?: number) => string }
const LangContext = createContext<Ctx | null>(null);

// Мова інтерфейсу: за замовчуванням польська, вибір запам'ятовується в браузері
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('pl');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY) as Lang | null;
      if (saved && saved in DICTS) setLangState(saved);
    } catch { /* приватний режим */ }
  }, []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(KEY, l); } catch { /* ignore */ }
  }, []);

  const t = useCallback((k: TKey, n?: number) => {
    const s = DICTS[lang][k] ?? pl[k] ?? k;
    return n === undefined ? s : s.replace('{n}', String(n));
  }, [lang]);

  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>;
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside LangProvider');
  return ctx;
}

// Помилки з бази (raise exception 'slot_taken' тощо) → зрозумілий текст
export function errorKey(message: string | undefined): TKey {
  const code = (message ?? '').match(/slot_taken|time_out_of_range|closed|parts_required|invalid_phone|invalid_name/)?.[0];
  return (code ? `err_${code}` : 'err_generic') as TKey;
}
