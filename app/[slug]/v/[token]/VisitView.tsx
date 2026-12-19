'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { visitDateTime } from '@/lib/format';
import { addVisitToken } from '@/lib/visits';
import type { Visit } from '@/lib/types';
import { LangSwitch } from '@/components/LangSwitch';
import { BackButton } from '@/components/BackButton';
import { Logo, ShopActions } from '@/components/ShopHeader';
import { ChatWidget } from '@/components/ChatWidget';
import { RemindCard } from '@/components/RemindCard';

export function VisitView({ visit, token, isNew }: { visit: Visit; token: string; isNew: boolean }) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shop = visit.shop;
  const { date, time } = visitDateTime(visit.starts_at, shop.timezone, lang);

  // Посилання з SMS чи листа теж додає візит у картку на сторінці майстерні
  useEffect(() => { addVisitToken(shop.slug, token); }, [shop.slug, token]);

  async function cancel() {
    setBusy(true);
    setError(null);
    const { error: err } = await createClient().rpc('cancel_visit', { p_token: token });
    setBusy(false);
    setConfirming(false);
    if (err) setError(err.message.includes('too_late') ? t('tooLate', visit.min_notice_hours) : t('err_generic'));
    else router.refresh();
  }

  const cancelled = visit.status === 'cancelled';
  const row = (label: string, value: string) => (
    <div><dt>{label}</dt><dd>{value}</dd></div>
  );

  return (
    <main className="app">
      <LangSwitch />
      <BackButton fallback={`/${shop.slug}`} />
      <header className="shop">
        <Logo shop={shop} size={44} />
        <div><b>{shop.name}</b>{shop.address && <p className="addr">{shop.address}</p>}</div>
      </header>

      <div className="done">
        {cancelled ? (
          <>
            <div className="okmark x">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </div>
            <h1>{visit.cancelled_by === 'shop' ? t('byShop') : t('cancelledT')}</h1>
            <p className="addr">{visit.cancelled_by === 'shop' ? `${visit.service_name} · ${date}, ${time}` : t('cancelledP')}</p>
          </>
        ) : (
          <>
            <div className="okmark" style={isNew ? undefined : { animation: 'none' }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </div>
            <h1>{t('doneT')}</h1>
            <p className="addr">{t('doneP')}</p>
            <dl className="ticket">
              {row(t('dService'), visit.service_name)}
              {row(t('dDate'), `${date}, ${time}`)}
              {row(t('dName'), visit.customer_name)}
              {visit.parts && row(t('dParts'), t(visit.parts === 'shop' ? 'partsShop' : 'partsOwn'))}
              {visit.comment && row(t('dComment'), visit.comment)}
            </dl>
            <ShopActions shop={{ ...shop }} />
            {visit.status === 'confirmed' && new Date(visit.starts_at).getTime() > Date.now() && <RemindCard slug={shop.slug} token={token} />}
          </>
        )}

        <div className="stack" style={{ marginTop: 16 }}>
          <Link className={cancelled ? 'cta' : 'ghost'} href={`/${shop.slug}`}>{t('again')}</Link>
        </div>

        {!cancelled && visit.status === 'confirmed' && (
          confirming ? (
            <div className="card" style={{ marginTop: 16 }}>
              <p style={{ margin: '0 0 12px', fontWeight: 600 }}>{t('cancelSure')}</p>
              <div className="choice">
                <button type="button" onClick={() => setConfirming(false)}>{t('no')}</button>
                <button type="button" aria-pressed="true" disabled={busy} onClick={cancel}>{t('yesCancel')}</button>
              </div>
            </div>
          ) : visit.can_cancel ? (
            <button className="linkbtn" type="button" onClick={() => setConfirming(true)}>{t('cancelBk')}</button>
          ) : (
            <p className="hint" style={{ marginTop: 12 }}>{t('tooLate', visit.min_notice_hours)}</p>
          )
        )}
        {error && <p className="err">{error}</p>}
      </div>

      {/* Чат щодо цього візиту */}
      <ChatWidget shop={shop} visitToken={token} />
    </main>
  );
}
