'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAdminT, type AdminKey } from '@/lib/admin-i18n';
import type { Shop } from '@/lib/types';
import { TopBar } from '@/components/TopBar';
import { Logo } from '@/components/ShopHeader';
import { ShopProvider } from './ShopContext';
import { OwnerChatProvider } from './_chat/OwnerChat';
import { PushBanner } from './_push/PushBanner';
import { InstallBanner } from './_push/InstallBanner';

// Іконки розділів (обведення, колір береться з тексту)
const ICONS = {
  bookings: <><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M8 2v4M16 2v4M3 10h18" /></>,
  services: <><path d="M14.7 6.3a4 4 0 0 0 5 5l-9.4 9.4a2.1 2.1 0 0 1-3-3z" /><path d="M14.7 6.3 17 4" /></>,
  hours: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  look: <><path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4 0-.8.6-1.5 1.5-1.5H16a5 5 0 0 0 5-5c0-4.1-4-7.5-9-7.5z" /><circle cx="7.5" cy="11" r="1" /><circle cx="10.5" cy="7.5" r="1" /><circle cx="15" cy="8" r="1" /></>,
  share: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><path d="M14 14h3v3M21 14v7h-7" /></>,
  stats: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>,
};
type IconKey = keyof typeof ICONS;

const Icon = ({ name }: { name: IconKey }) => (
  <svg className="navIcon" viewBox="0 0 24 24" aria-hidden="true">{ICONS[name]}</svg>
);

// Розділи панелі. Новий розділ = новий рядок тут (+ текст у admin-i18n і сторінка в app/admin/…)
const TABS: { href: string; label: AdminKey; short?: AdminKey; icon: IconKey }[] = [
  { href: '/admin', label: 'navBookings', icon: 'bookings' },
  { href: '/admin/services', label: 'navServices', icon: 'services' },
  { href: '/admin/hours', label: 'navHours', icon: 'hours' },
  { href: '/admin/look', label: 'navLook', icon: 'look' },
  { href: '/admin/share', label: 'navShare', short: 'navShareShort', icon: 'share' },
  // Пізніше:
  // { href: '/admin/stats', label: 'navStats', icon: 'stats' },
  // { href: '/admin/settings', label: 'navSettings', icon: 'settings' },
];

export function AdminShell({ shop, children }: { shop: Shop; children: React.ReactNode }) {
  const t = useAdminT();
  const pathname = usePathname();
  const tiles = useRef<HTMLElement>(null);
  const [mini, setMini] = useState(false);

  // Коли великі плитки зникли за верхнім краєм — показуємо тонкий рядок іконок
  useEffect(() => {
    const el = tiles.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setMini(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // 5 розділів — один ряд; більше — по 4 в ряд
  const cols = TABS.length <= 5 ? TABS.length : 4;

  return (
    <ShopProvider value={shop}>
      <TopBar slug={shop.slug} view="owner" />

      <header className="shop">
        <Logo shop={shop} size={44} />
        <div>
          <h1 style={{ fontSize: 26 }}>{shop.name}</h1>
          <p className="addr">{t('panel')}</p>
        </div>
      </header>

      {/* Великі плитки з підписами */}
      <nav ref={tiles} className="navTiles" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
        {TABS.map((tab) => (
          <Link key={tab.href} href={tab.href} aria-current={pathname === tab.href ? 'page' : undefined}>
            <Icon name={tab.icon} />
            <span>{t(tab.short ?? tab.label)}</span>
          </Link>
        ))}
      </nav>

      {/* Тонкий рядок іконок, що виїжджає зверху під час прокрутки */}
      <nav className={mini ? 'navMini show' : 'navMini'} aria-hidden={!mini}>
        <div style={{ gridTemplateColumns: `repeat(${TABS.length}, 1fr)` }}>
          {TABS.map((tab) => (
            <Link key={tab.href} href={tab.href} title={t(tab.label)} aria-label={t(tab.label)} tabIndex={mini ? 0 : -1}
                  aria-current={pathname === tab.href ? 'page' : undefined}>
              <Icon name={tab.icon} />
            </Link>
          ))}
        </div>
      </nav>

      {/* «Увімкнути сповіщення» — поки не увімкнені на цьому пристрої */}
      <InstallBanner />
      <PushBanner />

      {/* Чат: кругла кнопка внизу праворуч + список розмов (доступні з будь-якого розділу) */}
      <OwnerChatProvider>{children}</OwnerChatProvider>
    </ShopProvider>
  );
}