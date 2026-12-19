'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang, type TKey } from '@/lib/i18n';
import { getChatToken, setChatToken } from '@/lib/chat-storage';
import { clientPushState, clientPushSubscribe } from '@/lib/client-push';
import { getClientProfile, saveClientProfile } from '@/lib/client-profile';
import type { ClientChat, Shop } from '@/lib/types';
import { Logo } from './ShopHeader';

type ChatShop = Pick<Shop, 'slug' | 'name' | 'address' | 'phone' | 'maps_url' | 'logo_url'>;

const POLL_OPEN = 5000;     // поки чат відкритий — перевіряємо нові відповіді кожні 5 с
const POLL_CLOSED = 30000;  // поки закритий — лише цифра на кнопці, раз на 30 с
const QUESTIONS: TKey[] = ['chatQ1', 'chatQ2', 'chatQ3'];

// Кругла кнопка чату внизу праворуч + чат на весь екран телефона.
// visitToken — якщо відкрито зі сторінки «Ваш візит»: розмова прив'язується до цього запису
export function ChatWidget({ shop, visitToken, bottom = 20 }: { shop: ChatShop; visitToken?: string; bottom?: number }) {
  const { t, lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const [token, setToken] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [chat, setChat] = useState<ClientChat | null>(null);
  const [unread, setUnread] = useState(0);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');

  // Клієнт уже записувався з цього телефона — підставляємо його ім'я й телефон
  useEffect(() => {
    const p = getClientProfile();
    if (!p) return;
    setName((v) => v || p.name);
    setPhone((v) => v || p.phone);
  }, []);
  const [rodo, setRodo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TKey | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pushAsk, setPushAsk] = useState(false);       // «Сповістити, коли СТО відповість?»
  const [pushNote, setPushNote] = useState(false);     // «🔔 Сповістимо вас про відповідь»
  const pushNoKey = `zapisauto-chatpush-no-${shop.slug}`;

  // Токен з телефона (якщо клієнт уже писав цій майстерні)
  useEffect(() => { setToken(getChatToken(shop.slug)); }, [shop.slug]);

  const load = useCallback(async (tk: string) => {
    const { data, error: e } = await supabase.rpc('chat_get', { p_token: tk });
    if (!e && data) { setChat(data as ClientChat); setUnread(0); }
  }, [supabase]);

  // Відкриття: зі сторінки візиту — знаходимо/створюємо розмову цього запису
  async function openChat() {
    setOpen(true);
    setError(null);
    let tk = token ?? getChatToken(shop.slug);
    if (visitToken) {
      const { data } = await supabase.rpc('chat_open_visit', { p_visit: visitToken });
      if (typeof data === 'string') { tk = data; setToken(data); setChatToken(shop.slug, data); }
    }
    if (tk) load(tk);
    // Сповіщення вже дозволені — тихо прив'язуємо цю розмову до телефона
    if (tk && clientPushState() === 'granted') clientPushSubscribe(shop.slug, lang, false).catch(() => {});
  }

  // Натиснули на сповіщення «СТО відповіло» → сторінка відкривається з ?chat=1 → одразу відкриваємо чат
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('chat') !== '1') return;
    url.searchParams.delete('chat');
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    openChat();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Після повідомлення клієнта: дозвіл є — прив'язуємо мовчки; ще не питали — пропонуємо
  function afterSend() {
    const st = clientPushState();
    if (st === 'granted') { clientPushSubscribe(shop.slug, lang, false).catch(() => {}); return; }
    let said = false;
    try { said = !!localStorage.getItem(pushNoKey); } catch { /* ignore */ }
    if (st === 'default' && !said) setPushAsk(true);
  }

  async function enablePush() {
    setPushAsk(false);
    try {
      const st = await clientPushSubscribe(shop.slug, lang, true);
      if (st === 'granted') { setPushNote(true); setTimeout(() => setPushNote(false), 5000); }
    } catch (e) { console.error('[push] chat', e); }
  }

  function noPush() {
    setPushAsk(false);
    try { localStorage.setItem(pushNoKey, '1'); } catch { /* ignore */ }
  }

  // Оновлення: часто, коли відкрито; рідко (лише лічильник), коли закрито. На фоні вкладки — пауза
  useEffect(() => {
    if (!token) return;
    const tick = async () => {
      if (document.hidden) return;
      if (open) load(token);
      else {
        const { data } = await supabase.rpc('chat_unread', { p_token: token });
        if (typeof data === 'number') setUnread(data);
      }
    };
    tick();
    const id = setInterval(tick, open ? POLL_OPEN : POLL_CLOSED);
    return () => clearInterval(id);
  }, [token, open, load, supabase]);

  // Нове повідомлення → прокрутка донизу
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [chat?.messages.length, open]);

  // Поки чат відкритий, сторінка під ним не прокручується
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [open]);

  const needWho = !token;
  const phoneOk = phone.replace(/\D/g, '').length >= 9;
  const canSend = !!text.trim() && !busy && (!needWho || (name.trim().length >= 2 && phoneOk && rodo));

  async function send() {
    if (!canSend) return;
    setBusy(true);
    setError(null);
    const body = text.trim();
    let tk = token;
    let err;
    if (!tk) {
      const res = await supabase.rpc('chat_start', {
        p_slug: shop.slug, p_name: name.trim(), p_phone: phone.trim(), p_lang: lang, p_body: body,
      });
      err = res.error;
      if (typeof res.data === 'string') {
        const fresh: string = res.data; tk = fresh; setToken(fresh); setChatToken(shop.slug, fresh);
        saveClientProfile(name, phone);   // наступного разу не питаємо ім'я й телефон знову
      }
    } else {
      err = (await supabase.rpc('chat_send', { p_token: tk, p_body: body })).error;
    }
    setBusy(false);
    if (err || !tk) { setError(err?.message?.includes('rate') ? 'chatRate' : 'chatErr'); return; }
    setText('');
    load(tk);
    afterSend();
  }

  const time = (iso: string) => new Date(iso).toLocaleTimeString(lang === 'uk' ? 'uk-UA' : lang === 'ru' ? 'ru-RU' : 'pl-PL', { hour: '2-digit', minute: '2-digit' });
  const messages = chat?.messages ?? [];

  if (!open) {
    return (
      <>
        {!token && <div className="cwTip" style={{ bottom: bottom + 14 }}>{t('chatTip')}</div>}
        <button className="cwFab" type="button" style={{ bottom }} aria-label={t('chatOpen')} onClick={openChat}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg>
          {unread > 0 && <span className="cwBadge">{unread}</span>}
        </button>
      </>
    );
  }

  return (
    <div className="cw" role="dialog" aria-modal="true" aria-label={t('chatOpen')}>
      <div className="cwHead">
        <Logo shop={shop} size={38} />
        <div className="cwHeadT">
          <b>{shop.name}</b>
          <small><i className="cwDot" />{t('chatReply')}</small>
        </div>
        <button className="cwX" type="button" aria-label={t('chatClose')} onClick={() => setOpen(false)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      </div>

      {chat?.booking && (
        <div className="cwPin">{t('chatAbout')} <b>{chat.booking.service_name}</b></div>
      )}

      <div className="cwMsgs" ref={box}>
        <p className="cwSys">{t('chatHello')}</p>
        {messages.map((m, i) => (
          <div key={i} className={m.sender === 'client' ? 'cwM me' : 'cwM them'}>
            {m.body}<small>{time(m.at)}</small>
          </div>
        ))}
      </div>

      {messages.length === 0 && (
        <div className="cwChips">
          {QUESTIONS.map((q) => <button key={q} type="button" onClick={() => setText(t(q))}>{t(q)}</button>)}
        </div>
      )}

      {needWho && (
        <div className="cwWho">
          <p>{t('chatWho')}</p>
          <div className="cwTwo">
            <input className="field" placeholder={t('name')} autoComplete="given-name" maxLength={80}
                   value={name} onChange={(e) => setName(e.target.value)} />
            <input className="field" placeholder={t('phone')} type="tel" inputMode="tel" autoComplete="tel" maxLength={20}
                   value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <label className="cwRodo">
            <input type="checkbox" checked={rodo} onChange={(e) => setRodo(e.target.checked)} />
            <span>{t('chatRodo')}</span>
          </label>
        </div>
      )}

      {pushAsk && (
        <div className="cwPush">
          <span>🔔 {t('chatPushQ')}</span>
          <button type="button" className="btnSm pushOn" onClick={enablePush}>{t('chatPushYes')}</button>
          <button type="button" className="cwPushX" aria-label={t('chatClose')} onClick={noPush}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
      )}
      {pushNote && <p className="cwPushOk">{t('chatPushOn')}</p>}
      {error && <p className="err" style={{ margin: '0 12px 6px' }}>{t(error)}</p>}
      <div className="cwInp">
        <input className="field" placeholder={t('chatPh')} maxLength={1000} value={text}
               onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
        <button className="cwSend" type="button" aria-label={t('chatSend')} disabled={!canSend} onClick={send}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" /></svg>
        </button>
      </div>
    </div>
  );
}