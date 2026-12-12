'use client';
import Link from 'next/link';
import { useLang } from '@/lib/i18n';
import { BackButton } from '@/components/BackButton';
import { LangSwitch } from '@/components/LangSwitch';

// Показується, коли сторінки немає: неправильна адреса, видалене СТО, старе посилання
export default function NotFound() {
  const { t } = useLang();
  return (
    <div className="page">
      <main className="app" style={{ paddingBottom: 40 }}>
        <LangSwitch />
        <p className="code404">404</p>
        <h1>{t('notFoundT')}</h1>
        <p className="hint">{t('notFoundP')}</p>
        <div className="stack" style={{ marginTop: 24 }}>
          <BackButton className="cta" />
          <Link className="ghost" href="/">{t('home')}</Link>
        </div>
      </main>
    </div>
  );
}