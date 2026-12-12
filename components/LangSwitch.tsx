'use client';
import { useLang } from '@/lib/i18n';
import type { Lang } from '@/lib/types';

const LANGS: [Lang, string][] = [['pl', 'PL'], ['uk', 'UA'], ['ru', 'RU']];

export function LangSwitch() {
  const { lang, setLang } = useLang();
  return (
    <div className="top">
      <div className="seg" role="group" aria-label="Język">
        {LANGS.map(([code, label]) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>
        ))}
      </div>
    </div>
  );
}
