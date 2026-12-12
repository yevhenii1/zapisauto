'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import type { BusinessType } from '@/lib/types';
import { useShop } from '../ShopContext';

const TYPES: BusinessType[] = ['sto', 'tires', 'wash', 'detailing', 'diagnostics'];

// Дані СТО: назва, тип, адреса, місто, телефон, посилання на Google Maps
export function InfoCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const [name, setName] = useState(shop.name);
  const [address, setAddress] = useState(shop.address ?? '');
  const [phone, setPhone] = useState(shop.phone ?? '');
  const [maps, setMaps] = useState(shop.maps_url ?? '');
  const [city, setCity] = useState(shop.city ?? '');
  const [type, setType] = useState<BusinessType>(shop.business_type);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<'saved' | string | null>(null);

  async function save() {
    if (name.trim().length < 2) { setStatus(t('errShopName')); return; }
    if (maps.trim() && !maps.trim().startsWith('https://')) { setStatus(t('errMaps')); return; }
    setBusy(true);
    const { error } = await createClient().from('shops').update({
      name: name.trim(),
      address: address.trim() || null,
      phone: phone.trim() || null,
      maps_url: maps.trim() || null,
      city: city.trim().length >= 2 ? city.trim() : null,
      business_type: type,
    }).eq('id', shop.id);
    setBusy(false);
    setStatus(error ? t('errGeneric') : 'saved');
    if (!error) router.refresh();   // назва в шапці панелі оновиться одразу
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, type = 'text', placeholder = '') => (
    <>
      <label className="lbl" htmlFor={id}>{label}</label>
      <input className="field" id={id} type={type} value={value} placeholder={placeholder} maxLength={id === 'lMaps' ? 500 : 80}
             onChange={(e) => { set(e.target.value); setStatus(null); }} />
    </>
  );

  return (
    <div className="card">
      {field('lName', t('shopName'), name, setName)}
      <label className="lbl" htmlFor="lType">{t('bizType')}</label>
      <select className="field" id="lType" value={type}
              onChange={(e) => { setType(e.target.value as BusinessType); setStatus(null); }}>
        {TYPES.map((k) => <option key={k} value={k}>{t(`biz_${k}`)}</option>)}
      </select>
      {field('lAddr', t('address'), address, setAddress, 'text', 'ul. Fordońska 120, Bydgoszcz')}
      {field('lCity', t('city'), city, setCity, 'text', 'Bydgoszcz')}
      {field('lPhone', t('shopPhone'), phone, setPhone, 'tel', '+48 600 000 000')}
      {field('lMaps', t('mapsLink'), maps, setMaps, 'url', 'https://maps.app.goo.gl/...')}
      <p className="hint small" style={{ marginTop: 6 }}>{t('mapsHint')}</p>

      {status && status !== 'saved' && <p className="err">{status}</p>}
      <div style={{ height: 12 }} />
      <button className="cta" type="button" disabled={busy} onClick={save}>
        {busy ? t('saving') : status === 'saved' ? `✓ ${t('saved')}` : t('save')}
      </button>
    </div>
  );
}