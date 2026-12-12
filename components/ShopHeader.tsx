'use client';
import { useLang } from '@/lib/i18n';
import { initials, mapsUrl } from '@/lib/format';
import type { Shop } from '@/lib/types';
import type { RealSeason } from '@/lib/season';
import { SeasonDeco } from './SeasonDeco';

type HeaderShop = Pick<Shop, 'name' | 'address' | 'phone' | 'maps_url' | 'logo_url'> & Partial<Pick<Shop, 'cover_url'>>;

export function Logo({ shop, size }: { shop: HeaderShop; size?: number }) {
  const style = size ? { width: size, height: size, fontSize: size * 0.43 } : undefined;
  return (
    <div className="logo" style={style}>
      {shop.logo_url ? <img src={shop.logo_url} alt="" /> : initials(shop.name)}
    </div>
  );
}

export function ShopActions({ shop }: { shop: HeaderShop }) {
  const { t } = useLang();
  return (
    <div className="actions">
      {shop.address && (
        <a className="pill" href={mapsUrl(shop)} target="_blank" rel="noopener noreferrer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 21 3l-8 18-2-8z" /></svg>
          {t('route')}
        </a>
      )}
      {shop.phone && (
        <a className="pill" href={`tel:${shop.phone.replace(/\s/g, '')}`}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z" /></svg>
          {t('call')}
        </a>
      )}
    </div>
  );
}

export function ShopHeader({ shop, season }: { shop: HeaderShop; season?: RealSeason | null }) {
  return (
    <>
      {shop.cover_url && <div className="cover" style={{ backgroundImage: `url("${shop.cover_url}")` }} />}
      <header className={shop.cover_url ? 'shop withCover' : 'shop'}>
        {season && <SeasonDeco season={season} />}
        <Logo shop={shop} />
        <div>
          <h1>{shop.name}</h1>
          {shop.address && <p className="addr">{shop.address}</p>}
          {shop.phone && <p className="addr" style={{ fontVariantNumeric: 'tabular-nums' }}>{shop.phone}</p>}
        </div>
      </header>
      <ShopActions shop={shop} />
    </>
  );
}


