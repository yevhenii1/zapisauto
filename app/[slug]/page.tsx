import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { SHOP_PUBLIC_FIELDS, type Service, type Shop } from '@/lib/types';
import { themeVars } from '@/lib/format';
import { activeSeason, SEASON_TINT } from '@/lib/season';
import { BRAND_FONTS } from '@/lib/fonts';
import { BookingPage } from './BookingPage';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ slug: string }> };

async function loadShop(slug: string) {
  const supabase = await createClient();
  const { data: shop } = await supabase
    .from('shops').select(`${SHOP_PUBLIC_FIELDS}, owner_id`).eq('slug', slug)
    .maybeSingle<Shop & { owner_id: string }>();
  return { supabase, shop };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const { shop } = await loadShop(slug);
  return shop
    ? {
        title: shop.name, description: shop.address ?? undefined,
        // Сторінку СТО можна встановити на телефон як застосунок (своя назва й іконка)
        manifest: `/api/manifest/${shop.slug}`,
        appleWebApp: { capable: true, title: shop.name.slice(0, 30) },
        icons: { apple: `/api/icon/${shop.slug}?s=180` },
      }
    : { title: 'ZapisAuto' };
}

// Сторінка запису для клієнтів майстерні: zapisauto.pl/<slug>
export default async function ShopPage({ params }: Props) {
  const { slug } = await params;
  const { supabase, shop } = await loadShop(slug);
  if (!shop) notFound();

  // Власник цієї майстерні бачить угорі перемикач «Клієнт / Власник»
  const { data: { user } } = await supabase.auth.getUser();
  const isOwner = user?.id === shop.owner_id;

  const { data: services } = await supabase
    .from('services').select('*')
    .eq('shop_id', shop.id).eq('active', true)
    .order('position').order('created_at');

  // Сезонне оформлення рахуємо на сервері, щоб у всіх клієнтів воно було однакове
  const season = activeSeason(shop.season, shop.timezone);
  const style = {
    ...themeVars(shop),
    ...(season ? { '--season': SEASON_TINT[season] } : {}),
    ...(shop.brand_font ? { '--display': BRAND_FONTS[shop.brand_font].family } : {}), // шрифт назви з конструктора
  };

  return (
    <div className="page" style={style} data-season={season ?? undefined}>
      <BookingPage shop={shop} services={(services ?? []) as Service[]} isOwner={isOwner} season={season} />
    </div>
  );
}
