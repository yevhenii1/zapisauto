'use client';
import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { slugify } from '@/lib/format';
import { LangSwitch } from '@/components/LangSwitch';

// Приклади послуг, які власник потім змінить
const STARTER_SERVICES = [
  { name: 'Mycie ręczne', duration_min: 60, price_from: 60, asks_parts: false },
  { name: 'Wymiana opon', duration_min: 45, price_from: 120, asks_parts: false },
  { name: 'Wymiana oleju i filtrów', duration_min: 60, price_from: 180, asks_parts: true },
  { name: 'Diagnostyka komputerowa', duration_min: 30, price_from: 100, asks_parts: false },
  { name: 'Wymiana klocków hamulcowych', duration_min: 90, price_from: 150, asks_parts: true },
];

export function Onboarding({ userId }: { userId: string }) {
  const { t } = useLang();
  const router = useRouter();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finalSlug = slugEdited ? slug : slugify(name);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { data: shop, error: err } = await supabase
      .from('shops')
      .insert({ owner_id: userId, name: name.trim(), slug: finalSlug, address: address.trim() || null, phone: phone.trim() || null })
      .select('id').single();

    if (err || !shop) {
      setError(err?.code === '23505' ? t('slugTaken') : t('createErr'));
      setBusy(false);
      return;
    }
    await supabase.from('services').insert(STARTER_SERVICES.map((s, i) => ({ ...s, shop_id: shop.id, position: i })));
    router.refresh();
  }

  return (
    <>
      <LangSwitch />
      <h1>{t('onbT')}</h1>
      <p className="hint">{t('onbP')}</p>
      <form onSubmit={submit}>
        <label className="lbl" htmlFor="name">{t('shopName')}</label>
        <input className="field" id="name" required minLength={2} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />

        <label className="lbl" htmlFor="slug">{t('slugLbl')}</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="muted small">zapisauto.pl/</span>
          <input className="field" id="slug" required pattern="[a-z0-9][a-z0-9-]{2,39}"
                 value={finalSlug} onChange={(e) => { setSlugEdited(true); setSlug(slugify(e.target.value)); }} />
        </div>

        <label className="lbl" htmlFor="address">{t('address')}</label>
        <input className="field" id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="ul. Fordońska 120, Bydgoszcz" />

        <label className="lbl" htmlFor="phone">{t('shopPhone')}</label>
        <input className="field" id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+48 600 000 000" />

        {error && <p className="err">{error}</p>}
        <div style={{ height: 16 }} />
        <button className="cta" type="submit" disabled={busy}>{busy ? t('creating') : t('createShop')}</button>
      </form>
    </>
  );
}
