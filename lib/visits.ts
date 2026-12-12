// Токени записів клієнта зберігаються на його телефоні, окремо для кожної майстерні
const key = (slug: string) => `zapisauto-visits-${slug}`;

export function getVisitTokens(slug: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(slug)) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function setVisitTokens(slug: string, tokens: string[]) {
  try { localStorage.setItem(key(slug), JSON.stringify([...new Set(tokens)].slice(-10))); } catch { /* ignore */ }
}

export function addVisitToken(slug: string, token: string) {
  setVisitTokens(slug, [...getVisitTokens(slug), token]);
}
