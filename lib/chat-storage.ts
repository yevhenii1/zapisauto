// Токен розмови клієнта з майстернею зберігається на його телефоні (як токени візитів)
const key = (slug: string) => `zapisauto-chat-${slug}`;

export function getChatToken(slug: string): string | null {
  try { return localStorage.getItem(key(slug)); } catch { return null; }
}

export function setChatToken(slug: string, token: string) {
  try { localStorage.setItem(key(slug), token); } catch { /* ignore */ }
}