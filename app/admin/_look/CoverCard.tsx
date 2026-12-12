'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { hexToRgb } from '@/lib/palette';
import { useShop } from '../ShopContext';
import { AiBackground } from './AiBackground';

type Look = 'natural' | 'dark' | 'brand';
const LOOKS: Look[] = ['natural', 'dark', 'brand'];
const W = 1600, H = 900; // фон зберігаємо 16:9, 1600×900 JPEG (~200–300 КБ)

// Малюємо фото на полотно: обрізаємо до 16:9 зі зсувом pos (0 — початок, 1 — кінець) і накладаємо обраний стиль
function paint(cv: HTMLCanvasElement, img: HTMLImageElement, pos: number, look: Look, color: string) {
  const g = cv.getContext('2d')!;
  const w = cv.width, h = cv.height;
  const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  g.drawImage(img, (w - dw) * (dw > w ? pos : 0.5), (h - dh) * (dh > h ? pos : 0.5), dw, dh);

  if (look === 'dark' || look === 'brand') {
    g.fillStyle = `rgba(0,0,0,${look === 'dark' ? 0.4 : 0.3})`;
    g.fillRect(0, 0, w, h);
  }
  if (look === 'brand') {
    const [r, gr, b] = hexToRgb(color);
    g.globalCompositeOperation = 'overlay';
    g.fillStyle = `rgba(${r},${gr},${b},0.55)`;
    g.fillRect(0, 0, w, h);
    // легкий фірмовий відблиск з правого верхнього кута
    g.globalCompositeOperation = 'screen';
    const glow = g.createRadialGradient(w, 0, 0, w, 0, w * 0.7);
    glow.addColorStop(0, `rgba(${r},${gr},${b},0.35)`);
    glow.addColorStop(1, `rgba(${r},${gr},${b},0)`);
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  }
  g.globalCompositeOperation = 'source-over';
}

// Фон шапки з власного фото майстерні: обрізка 16:9, затемнення або колір бренду, без ШІ
export function CoverCard() {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [pos, setPos] = useState(0.5);
  const [look, setLook] = useState<Look>('brand');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [aiPreview, setAiPreview] = useState<string | null>(null);

  // Перемальовуємо попередній перегляд при кожній зміні
  useEffect(() => {
    if (img && preview.current) paint(preview.current, img, pos, look, shop.primary_color);
  }, [img, pos, look, shop.primary_color]);

  function pick(file: File) {
    setError(false);
    const url = URL.createObjectURL(file);
    const i = new Image();
    i.onload = () => { setImg(i); setPos(0.5); };
    i.onerror = () => { URL.revokeObjectURL(url); setError(true); };
    i.src = url;
    if (input.current) input.current.value = '';
  }

  function cancel() {
    if (img) URL.revokeObjectURL(img.src);
    setImg(null);
    setAiPreview(null);
  }

  async function save() {
    if (!img) return;
    setBusy(true);
    setError(false);
    try {
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      paint(cv, img, pos, look, shop.primary_color);
      const blob = await new Promise<Blob>((resolve, reject) =>
        cv.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/jpeg', 0.82));

      const supabase = createClient();
      const path = `${shop.id}/cover.jpg`;
      const { error: upErr } = await supabase.storage.from('branding')
        .upload(path, blob, { upsert: true, contentType: 'image/jpeg', cacheControl: '3600' });
      if (upErr) throw upErr;
      const url = `${supabase.storage.from('branding').getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
      const { error: dbErr } = await supabase.from('shops').update({ cover_url: url }).eq('id', shop.id);
      if (dbErr) throw dbErr;
      cancel();
      router.refresh();
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    const supabase = createClient();
    await supabase.storage.from('branding').remove([`${shop.id}/cover.jpg`]);
    await supabase.from('shops').update({ cover_url: null }).eq('id', shop.id);
    setBusy(false);
    router.refresh();
  }

    // Для ШІ: обрізане фото без накладань, 1536×864 JPEG у base64
  function sourceJpeg() {
    const cv = document.createElement('canvas');
    cv.width = 1536;
    cv.height = 864;
    paint(cv, img!, pos, 'natural', shop.primary_color);
    return cv.toDataURL('image/jpeg', 0.85).split(',')[1];
  }

  // Портретне фото рухаємо вгору-вниз, широке — вліво-вправо
  const tall = img ? img.naturalWidth / img.naturalHeight < W / H : true;

  return (
    <div className="card">
      {img ? (
        <>
          {aiPreview && <img className="coverPrev" src={aiPreview} alt="" />}
          <canvas ref={preview} className="coverPrev" width={640} height={360} hidden={!!aiPreview} />
          <label className="lbl" htmlFor="lCoverPos">{t(tall ? 'coverPosV' : 'coverPosH')}</label>
          <input id="lCoverPos" type="range" min={0} max={1} step={0.01} value={pos} className="range"
                 onChange={(e) => setPos(Number(e.target.value))} />

          <label className="lbl">{t('coverLook')}</label>
          <div className="choice three">
            {LOOKS.map((l) => (
              <button key={l} type="button" aria-pressed={look === l} onClick={() => setLook(l)}>
                {t(`look_${l}`)}
              </button>
            ))}
          </div>

          {error && <p className="err">{t('errCover')}</p>}
          <div style={{ height: 12 }} />
          <button className="cta" type="button" disabled={busy} onClick={save}>
            {busy ? t('uploading') : t('save')}
          </button>
          <button className="btnSm" type="button" disabled={busy} onClick={cancel}
                  style={{ width: '100%', marginTop: 8 }}>
            {t('cancel')}
          </button>
          <div className="aiSep">{t('aiOr')}</div>
          <AiBackground photo={sourceJpeg} onApplied={cancel} onPreview={setAiPreview} />
        </>
      ) : (
        <>
            {aiPreview || shop.cover_url
            ? <img className="coverPrev" src={aiPreview ?? shop.cover_url!} alt="" />
            : <div className="coverPrev empty">{t('coverEmpty')}</div>}
          <div className="stack" style={{ marginTop: 10 }}>
            <label className="btnSm" style={{ textAlign: 'center', cursor: 'pointer' }}>
              {shop.cover_url ? t('coverChange') : t('coverUpload')}
              <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden
                     onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); }} />
            </label>
            {shop.cover_url && (
              <button className="btnSm danger" type="button" disabled={busy} onClick={remove}>{t('coverRemove')}</button>
            )}
          </div>
          <p className="hint small" style={{ marginTop: 10 }}>{t('coverHint')}</p>
          {error && <p className="err">{t('errCover')}</p>}
          <div className="aiSep">{t('aiOr')}</div>
          <AiBackground onPreview={setAiPreview} />
        </>
      )}
    </div>
  );
}