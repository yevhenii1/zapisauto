'use client';
import { useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { timeInTz } from '@/lib/tz';
import type { Booking, TimeBlock } from '@/lib/types';
import { useOwnerChat } from '../_chat/OwnerChat';

// Один запис у списку дня: час і послуга зверху, клієнт і коментар нижче, кнопки окремим рядком унизу
export function BookingItem({ b, tz, flash, onChange }: { b: Booking; tz: string; flash?: boolean; onChange: () => void }) {
  const t = useAdminT();
  const chat = useOwnerChat();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = b.status === 'confirmed';
  const conv = chat.byBooking[b.id];
  const canChat = b.source === 'online' || !!conv;   // записаний по телефону без розмови — чату немає

  async function setStatus(status: 'no_show' | 'cancelled') {
    setBusy(true);
    await createClient().from('bookings')
      .update(status === 'cancelled' ? { status, cancelled_by: 'shop' } : { status })
      .eq('id', b.id);
    setBusy(false);
    setConfirming(false);
    onChange();
  }

  const statusTag =
    b.status === 'confirmed' ? <span className="tag ok">{t('stConfirmed')}</span>
    : b.status === 'no_show' ? <span className="tag warn">{t('stNoShow')}</span>
    : b.status === 'done' ? <span className="tag">{t('stDone')}</span>
    : <span className="tag bad">{b.cancelled_by === 'client' ? t('stCancelledClient') : t('stCancelledShop')}</span>;

  return (
    <div id={`bk-${b.id}`} className={`bk${active ? '' : ' dim'}${flash ? ' flash' : ''}`}>
      <div className="bkTop">
       <div className="bkTm">{timeInTz(b.starts_at, tz)}<small>{t('until')} {timeInTz(b.ends_at, tz)}</small></div>
        <div className="bkMain">
          <b>{b.service_name}</b>
          <div className="meta">
            {b.customer_name} · <a href={`tel:${b.customer_phone.replace(/\s/g, '')}`}>{b.customer_phone}</a>
          </div>
        </div>
      </div>
      {b.comment && <div className="cmt">{b.comment}</div>}
      <div className="tags">
        {statusTag}
        {b.parts && <span className="tag">{t(b.parts === 'shop' ? 'partsShop' : 'partsOwn')}</span>}
        <span className="tag">{b.source === 'manual' ? t('srcManual') : t('srcOnline')}</span>
        <span className="tag">{b.lang.toUpperCase()}</span>
      </div>

      {active && confirming ? (
        <div className="confirm">
          <span>{t('cancelSure')}</span>
          <button type="button" className="btnSm" onClick={() => setConfirming(false)}>{t('no')}</button>
          <button type="button" className="btnSm danger" disabled={busy} onClick={() => setStatus('cancelled')}>{t('yes')}</button>
        </div>
      ) : (
        <div className="bkActs">
          <div className="g">
            {canChat && (
              <button type="button" className="bkChat" onClick={() => chat.openForBooking(b.id)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
                {t('ocChat')}
                {conv && conv.unread_owner > 0 && <span className="cwBadge">{conv.unread_owner}</span>}
              </button>
            )}
            <a className="bkCall" href={`tel:${b.customer_phone.replace(/\s/g, '')}`} aria-label={t('ocCall')}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" /></svg>
            </a>
          </div>
          {active && (
            <div className="g r">
              <button type="button" disabled={busy} onClick={() => setStatus('no_show')}>{t('markNoShow')}</button>
              <button type="button" className="danger" onClick={() => setConfirming(true)}>{t('cancel')}</button>
            </div>
          )}
        </div>
      )}
      {!canChat && <p className="bkNoChat">{t('ocNoChat')}</p>}
    </div>
  );
}

// Заблоковані години в списку дня
export function BlockItem({ block, tz, onChange }: { block: TimeBlock; tz: string; onChange: () => void }) {
  const t = useAdminT();

  async function remove() {
    await createClient().from('time_blocks').delete().eq('id', block.id);
    onChange();
  }

  return (
    <div className="item block">
      <div className="tm">{timeInTz(block.starts_at, tz)}<small>{timeInTz(block.ends_at, tz)}</small></div>
      <div className="body">
        <b>{t('block')}</b>
        {block.reason && <div className="meta">{block.reason}</div>}
      </div>
      <div className="itemAct">
        <button type="button" className="danger" onClick={remove}>{t('remove')}</button>
      </div>
    </div>
  );
}
