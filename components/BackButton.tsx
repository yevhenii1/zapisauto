'use client';
import { useRouter } from 'next/navigation';
import { useLang } from '@/lib/i18n';

// Кнопка «Назад»: повертає на попередню сторінку.
// Якщо сторінку відкрили напряму (з SMS, закладки), веде на fallback.
export function BackButton({ fallback = '/', className = 'back' }: { fallback?: string; className?: string }) {
  const router = useRouter();
  const { t } = useLang();

  function goBack() {
    if (window.history.length > 1) router.back();
    else router.push(fallback);
  }

  return (
    <button type="button" className={className} onClick={goBack}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"
           strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      {t('back')}
    </button>
  );
}