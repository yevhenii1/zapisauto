'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { dayDate, locale, todayIn, visitDateTime } from '@/lib/format';
import { getVisitTokens, setVisitTokens } from '@/lib/visits';
import type { Visit } from '@/lib/types';

type Item = Visit & { token: string };

// Картка «Ваш візит»: майбутні записи, зроблені з цього телефону
export function MyVisits({ slug, timezone }: { slug: string; timezone: string }) {
  const { t, lang } = useLang();
  const [items, setItems] = useState<Item[]>([]);

  useEffect(() => {
    const tokens = getVisitTokens(slug);
    if (!tokens.length) return;
    const supabase = createClient();
    Promise.all(tokens.map(async (token) => {
      const { data } = await supabase.rpc('get_visit', { p_token: token });
      return data ? ({ ...(data as Visit), token }) : null;
    })).then((res) => {
      const now = Date.now();
      const upcoming = res.filter((v): v is Item => !!v && v.status !== 'no_show' && !(v.status === 'cancelled' && v.cancelled_by === 'client') && new Date(v.ends_at).getTime() > now)
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
      setVisitTokens(slug, upcoming.map((v) => v.token));  // минулі прибираємо з телефону
      setItems(upcoming);
    });
  }, [slug]);

  if (!items.length) return null;

  const today = todayIn(timezone);
  const tomorrow = new Date(dayDate(today).getTime() + 864e5).toISOString().slice(0, 10);
  const rel = (day: string) => day === today ? t('today') : day === tomorrow ? t('tomorrow')
    : new Intl.DateTimeFormat(locale(lang), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(dayDate(day));

  return (
    <section className="mine">
      <h2>{t(items.length > 1 ? 'myTs' : 'myT')}</h2>
      {items.map((v) => {
        const { time, day, date } = visitDateTime(v.starts_at, timezone, lang);
        const cancelled = v.status === 'cancelled';
        return (
          <div className="visit" key={v.token} style={cancelled ? { opacity: 0.6 } : undefined}>
            <div className="when"><b>{time}</b><span>{rel(day)}</span></div>
            <div className="what">
              <b>{v.service_name}</b>
              <div className="meta">
                {cancelled
                  ? <span style={{ color: 'var(--bad)', fontWeight: 600 }}>{v.cancelled_by === 'shop' ? t('byShop') : t('cancelledT')}</span>
                  : v.parts ? t(v.parts === 'shop' ? 'partsShop' : 'partsOwn') : date}
              </div>
            </div>
            <Link className="more" href={`/${slug}/v/${v.token}`}>{t('details')}</Link>
          </div>
        );
      })}
    </section>
  );
}
