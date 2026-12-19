'use client';

// Ім'я й телефон клієнта, збережені на ЙОГО телефоні після першого запису або повідомлення в чат.
// Наступного разу поля заповнюються самі (у будь-якому СТО на ZapisAuto). На сервер окремо нічого не йде.
const KEY = 'zapisauto-client';

export interface ClientProfile { name: string; phone: string }

export function getClientProfile(): ClientProfile | null {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) || 'null') as ClientProfile | null;
    return p && typeof p.name === 'string' && typeof p.phone === 'string' ? p : null;
  } catch { return null; }
}

export function saveClientProfile(name: string, phone: string) {
  try { localStorage.setItem(KEY, JSON.stringify({ name: name.trim().slice(0, 80), phone: phone.trim().slice(0, 30) })); }
  catch { /* приватний режим — просто не зберігаємо */ }
}