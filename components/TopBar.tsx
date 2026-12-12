'use client';
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { useAdminT } from '@/lib/admin-i18n';
import type { Lang } from '@/lib/types';

const LANGS: [Lang, string][] = [['pl', 'PL'], ['uk', 'UA'], ['ru', 'RU']];

// Верхній рядок: перемикач «Клієнт / Власник» (лише для власника) і мова
export function TopBar({ slug, view }: { slug?: string; view?: 'client' | 'owner' }) {
  const { lang, setLang } = useLang();
  const t = useAdminT();

  return (
    <div className="top">
      {slug && view && (
        <nav className="seg" aria-label={t('panel')}>
          <Link href={`/${slug}`} aria-current={view === 'client' ? 'page' : undefined}>{t('client')}</Link>
          <Link href="/admin" aria-current={view === 'owner' ? 'page' : undefined}>{t('owner')}</Link>
        </nav>
      )}
      <div className="seg lang" role="group" aria-label="Język">
        {LANGS.map(([code, label]) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>
        ))}
      </div>
    </div>
  );
}