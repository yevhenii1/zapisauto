'use client';
import { useEffect } from 'react';
import { useLang } from '@/lib/i18n';
import { BackButton } from '@/components/BackButton';

// Показується, якщо сторінка впала з помилкою (немає інтернету, збій бази тощо)
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { t } = useLang();
  useEffect(() => { console.error(error); }, [error]);

  return (
    <div className="page">
      <main className="app" style={{ paddingBlock: 40 }}>
        <h1>{t('errorT')}</h1>
        <p className="hint">{t('errorP')}</p>
        <div className="stack" style={{ marginTop: 24 }}>
          <button className="cta" type="button" onClick={reset}>{t('retry')}</button>
          <BackButton className="ghost" />
        </div>
      </main>
    </div>
  );
}