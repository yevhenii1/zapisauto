'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useLang } from '@/lib/i18n';
import { timeInTz } from '@/lib/tz';
import { CONVERSATION_FIELDS, type ChatMessage, type Conversation, type Lang } from '@/lib/types';
import { useShop } from '../ShopContext';

// ---------------------------------------------------------------------
// Спільний стан чату для всієї панелі: список розмов, непрочитані, що відкрито
// ---------------------------------------------------------------------
type View = null | 'list' | { conv: string; from: 'list' | 'page' };
type NewFromChat = { convId: string; name: string; phone: string } | null;

interface Ctx {
  convs: Conversation[];
  unreadTotal: number;
  byBooking: Record<string, Conversation>;
  view: View;
  setView: (v: View) => void;
  openForBooking: (bookingId: string) => Promise<boolean>;  // false — чату немає (запис по телефону)
  newFromChat: NewFromChat;            // «+ Записати» з чату: підставити ім'я й телефон у форму запису
  clearNewFromChat: () => void;
  startBooking: (c: Conversation) => void;
  reload: () => void;
}
const ChatCtx = createContext<Ctx | null>(null);
export const useOwnerChat = () => {
  const c = useContext(ChatCtx);
  if (!c) throw new Error('useOwnerChat outside OwnerChatProvider');
  return c;
};

export function OwnerChatProvider({ children }: { children: ReactNode }) {
  const shop = useShop();
  const router = useRouter();
  const pathname = usePathname();
  const supabase = useMemo(() => createClient(), []);
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [view, setView] = useState<View>(null);
  const [newFromChat, setNewFromChat] = useState<NewFromChat>(null);

  const reload = useCallback(async () => {
    const { data } = await supabase.from('conversations').select(CONVERSATION_FIELDS)
      .eq('shop_id', shop.id).order('last_message_at', { ascending: false }).limit(100);
    setConvs((data ?? []) as Conversation[]);
  }, [supabase, shop.id]);

  // Список розмов: одразу + миттєво через Realtime + запасне оновлення раз на хвилину
  useEffect(() => {
    reload();
    const ch = supabase.channel(`convs-${shop.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `shop_id=eq.${shop.id}` }, () => reload())
      .subscribe();
    const id = setInterval(reload, 60_000);
    return () => { supabase.removeChannel(ch); clearInterval(id); };
  }, [supabase, shop.id, reload]);

    // Відкрили панель із push-сповіщення (/admin?chat=…) — одразу показуємо цю розмову
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('chat');
    if (!id) return;
    setView({ conv: id, from: 'page' });
    params.delete('chat');
    const q = params.toString();
    window.history.replaceState(null, '', window.location.pathname + (q ? `?${q}` : ''));
  }, []);

  const byBooking = useMemo(
    () => Object.fromEntries(convs.filter((c) => c.booking_id).map((c) => [c.booking_id!, c])),
    [convs],
  );
  const unreadTotal = convs.reduce((a, c) => a + c.unread_owner, 0);

  const openForBooking = useCallback(async (bookingId: string) => {
    const known = byBooking[bookingId];
    if (known) { setView({ conv: known.id, from: 'page' }); return true; }
    const { data, error } = await supabase.rpc('owner_chat_for_booking', { p_booking: bookingId });
    if (error || typeof data !== 'string') return false;
    await reload();
    setView({ conv: data, from: 'page' });
    return true;
  }, [byBooking, supabase, reload]);

  const startBooking = useCallback((c: Conversation) => {
    setNewFromChat({ convId: c.id, name: c.client_name, phone: c.client_phone });
    setView(null);
    if (pathname !== '/admin') router.push('/admin');
  }, [pathname, router]);

  const value: Ctx = {
    convs, unreadTotal, byBooking, view, setView, openForBooking,
    newFromChat, clearNewFromChat: () => setNewFromChat(null), startBooking, reload,
  };
  return (
    <ChatCtx.Provider value={value}>
      {children}
      <OwnerChatPanel />
    </ChatCtx.Provider>
  );
}

// Готові відповіді мовою клієнта
const QUICK: Record<Lang, string[]> = {
  pl: ['Tak, mamy wolny termin', 'Oddzwonię za 5 minut', 'Proszę zarezerwować przez stronę 👍', 'Do zobaczenia!'],
  uk: ['Так, є вільний час', 'Передзвоню за 5 хвилин', 'Запишіться, будь ласка, через сторінку 👍', 'До зустрічі!'],
  ru: ['Да, есть свободное время', 'Перезвоню через 5 минут', 'Запишитесь, пожалуйста, через страницу 👍', 'До встречи!'],
};

const Svg = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
);
const I_CHAT = 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z';
const I_X = 'M18 6 6 18M6 6l12 12';
const I_BACK = 'm15 18-6-6 6-6';
const I_SEND = 'M22 2 11 13M22 2l-7 20-4-9-9-4z';
const I_PHONE = 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z';
const I_CAL = 'M3 7a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM8 2v4M16 2v4M3 10h18';

// ---------------------------------------------------------------------
// Кругла кнопка, список розмов і сама розмова
// ---------------------------------------------------------------------
function OwnerChatPanel() {
  const { convs, unreadTotal, view, setView } = useOwnerChat();
  const t = useAdminT();

  useEffect(() => {
    if (!view) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = prev; };
  }, [view]);

  if (!view) {
    return (
      <button className="cwFab" type="button" style={{ bottom: 20 }} aria-label={t('ocTitle')} onClick={() => setView('list')}>
        <Svg d={I_CHAT} />
        {unreadTotal > 0 && <span className="cwBadge">{unreadTotal}</span>}
      </button>
    );
  }
  if (view === 'list') return <ConvList convs={convs} />;
  return <Thread key={view.conv} convId={view.conv} back={view.from === 'list' ? 'list' : null} />;
}

function ConvList({ convs }: { convs: Conversation[] }) {
  const { setView } = useOwnerChat();
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();

  const when = (iso: string) => {
    const d = new Date(iso);
    const same = d.toDateString() === new Date().toDateString();
    return same ? timeInTz(iso, shop.timezone)
      : d.toLocaleDateString(lang === 'pl' ? 'pl-PL' : lang === 'ru' ? 'ru-RU' : 'uk-UA', { day: 'numeric', month: 'short', timeZone: shop.timezone });
  };

  return (
    <div className="cw" role="dialog" aria-modal="true" aria-label={t('ocTitle')}>
      <div className="cwHead">
        <div className="cwHeadT"><b style={{ fontSize: 18 }}>{t('ocTitle')}</b></div>
        <button className="cwX" type="button" aria-label={t('ocClose')} onClick={() => setView(null)}><Svg d={I_X} /></button>
      </div>
      <div className="ocList">
        {convs.length === 0 && <p className="cwSys" style={{ marginTop: 30 }}>{t('ocEmpty')}</p>}
        {convs.map((c) => (
          <button key={c.id} type="button" className={c.unread_owner ? 'ocConv unread' : 'ocConv'}
                  onClick={() => setView({ conv: c.id, from: 'list' })}>
            <span className="ocAv">{c.client_name.slice(0, 1).toUpperCase()}</span>
            <span className="ocT">
              <b>{c.client_name}<small>{when(c.last_message_at)}</small></b>
              <span className="ocPrev">{c.last_from === 'shop' ? `${t('ocYou')} ` : ''}{c.last_preview ?? ''}</span>
              {c.booking_id
                ? <span className="ocLbl">{t('ocHasBooking')}</span>
                : <span className="ocLbl new">{t('ocNoBooking')}</span>}
            </span>
            {c.unread_owner > 0 && <span className="ocNb">{c.unread_owner}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

function Thread({ convId, back }: { convId: string; back: 'list' | null }) {
  const { convs, setView, startBooking, reload } = useOwnerChat();
  const shop = useShop();
  const t = useAdminT();
  const { lang } = useLang();
  const supabase = useMemo(() => createClient(), []);
  const conv = convs.find((c) => c.id === convId) ?? null;
  const [msgs, setMsgs] = useState<ChatMessage[]>([]);
  const [booking, setBooking] = useState<{ service_name: string; starts_at: string; ends_at: string } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from('messages').select('id, sender, body, created_at')
      .eq('conversation_id', convId).order('created_at').limit(300);
    setMsgs((data ?? []) as ChatMessage[]);
    await supabase.rpc('owner_chat_read', { p_conv: convId });
  }, [supabase, convId]);

  // Повідомлення: одразу + нові миттєво через Realtime
  useEffect(() => {
    load();
    const ch = supabase.channel(`msgs-${convId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${convId}` },
        (p) => {
          const m = p.new as ChatMessage;
          setMsgs((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          if (m.sender === 'client') supabase.rpc('owner_chat_read', { p_conv: convId });
        })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [supabase, convId, load]);

  // Запис, до якого прив'язана розмова
  useEffect(() => {
    if (!conv?.booking_id) { setBooking(null); return; }
    supabase.from('bookings').select('service_name, starts_at, ends_at').eq('id', conv.booking_id).maybeSingle()
      .then(({ data }) => setBooking(data));
  }, [supabase, conv?.booking_id]);

  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [msgs.length]);

  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setError(false);
    const { error: e } = await supabase.rpc('owner_chat_send', { p_conv: convId, p_body: body });
    setBusy(false);
    if (e) { setError(true); return; }
    setText('');
    load();
    reload();
  }

  if (!conv) return null;
  const date = booking && new Date(booking.starts_at).toLocaleDateString(lang === 'pl' ? 'pl-PL' : lang === 'ru' ? 'ru-RU' : 'uk-UA',
    { weekday: 'long', day: 'numeric', month: 'long', timeZone: shop.timezone });

  return (
    <div className="cw" role="dialog" aria-modal="true" aria-label={conv.client_name}>
      <div className="cwHead">
        <button className="cwX" style={{ marginLeft: 0 }} type="button" aria-label={t('ocBack')}
                onClick={() => setView(back ?? null)}><Svg d={back ? I_BACK : I_X} /></button>
        <div className="cwHeadT">
          <b>{conv.client_name}</b>
          <small>{conv.client_phone} · {conv.lang.toUpperCase()}</small>
        </div>
        <a className="ocCall" href={`tel:${conv.client_phone.replace(/\s/g, '')}`} aria-label={t('ocCall')}><Svg d={I_PHONE} /></a>
      </div>

      <div className="ocPin">
        <Svg d={I_CAL} />
        {booking ? (
          <span><b>{booking.service_name}</b><small>{date} · {timeInTz(booking.starts_at, shop.timezone)}–{timeInTz(booking.ends_at, shop.timezone)}</small></span>
        ) : (
          <>
            <span><b>{t('ocNotBooked')}</b><small>{t('ocNotBookedHint')}</small></span>
            <button type="button" className="ocBook" onClick={() => startBooking(conv)}>{t('ocBook')}</button>
          </>
        )}
      </div>

      <div className="cwMsgs" ref={box}>
        {msgs.map((m) => (
          <div key={m.id} className={m.sender === 'shop' ? 'cwM me' : 'cwM them'}>
            {m.body}<small>{timeInTz(m.created_at, shop.timezone)}</small>
          </div>
        ))}
      </div>

      <div className="cwChips">
        {QUICK[conv.lang].map((q) => <button key={q} type="button" onClick={() => setText(q)}>{q}</button>)}
      </div>
      {error && <p className="err" style={{ margin: '0 12px 6px' }}>{t('errGeneric')}</p>}
      <div className="cwInp">
        <input className="field" placeholder={t('ocPh')} maxLength={1000} value={text}
               onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') send(); }} />
        <button className="cwSend" type="button" aria-label={t('ocSend')} disabled={!text.trim() || busy} onClick={send}>
          <Svg d={I_SEND} />
        </button>
      </div>
    </div>
  );
}
