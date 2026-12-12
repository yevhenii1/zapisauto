'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';
import { useShop } from '../ShopContext';

const ERRORS: Record<string, 'errAiQuota' | 'errAiBusy' | 'errAiDaily'> = {
  quota: 'errAiQuota', busy: 'errAiBusy', daily: 'errAiDaily',
};

// Фон від ШІ: «Згенерувати з нуля» або «Покращити моє фото» → 3 варіанти → вибір.
// Варіанти останньої генерації зберігаються: між ними можна перемикатися будь-коли, навіть через тиждень
export function AiBackground({ photo, onApplied, onPreview }: {
  photo?: () => string;   // якщо передано — режим «Покращити фото» (JPEG у base64)
  onApplied?: () => void;
  onPreview?: (url: string | null) => void;  // показати обраний варіант у великому перегляді вище
}) {
  const shop = useShop();
  const t = useAdminT();
  const router = useRouter();
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [images, setImages] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadUsage = useCallback(async () => {
    const { data } = await createClient().rpc('ai_usage', { p_shop: shop.id });
    const row = (data as { kind: string; used: number; quota: number }[] | null)?.find((r) => r.kind === 'background');
    if (row) setUsage({ used: row.used, quota: row.quota });
  }, [shop.id]);

  // Остання вдала генерація фону — її 3 варіанти показуємо завжди
  const loadLast = useCallback(async () => {
    const supabase = createClient();
    const { data } = await supabase.from('ai_generations')
      .select('images').eq('shop_id', shop.id).eq('kind', 'background').eq('status', 'done')
      .order('created_at', { ascending: false }).limit(1).maybeSingle<{ images: string[] }>();
    const urls = (data?.images ?? []).map((p) => supabase.storage.from('branding').getPublicUrl(p).data.publicUrl);
    setImages(urls);
    // Якщо один з варіантів уже стоїть на сторінці — позначаємо його
    setChosen(urls.find((u) => u === shop.cover_url) ?? null);
  }, [shop.id, shop.cover_url]);

  useEffect(() => { loadUsage(); }, [loadUsage]);
  useEffect(() => { loadLast(); }, [loadLast]);

  async function run() {
    setBusy(true);
    setError(null);
    onPreview?.(null);
    try {
      const res = await fetch('/api/ai/background', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(photo ? { mode: 'enhance', image: photo() } : { mode: 'generate' }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setError(t(ERRORS[json.error] ?? 'errAi')); return; }
      // Нова генерація замінює попередні варіанти
      setImages(json.images);
      setChosen(json.images[0] ?? null);
      onPreview?.(json.images[0] ?? null);
    } catch {
      setError(t('errAi'));
    } finally {
      setBusy(false);
      loadUsage();
    }
  }

  function select(src: string) {
    setChosen(src);
    // Якщо натиснули на той, що вже стоїть, — показуємо звичайний вигляд
    onPreview?.(src === shop.cover_url ? null : src);
  }

  async function apply() {
    if (!chosen) return;
    setBusy(true);
    const { error: e } = await createClient().from('shops').update({ cover_url: chosen }).eq('id', shop.id);
    setBusy(false);
    if (e) { setError(t('errGeneric')); return; }
    onPreview?.(null);   // варіанти лишаються — можна знову перемкнутися
    router.refresh();
    onApplied?.();
  }

  const left = usage ? usage.quota - usage.used : null;
  const isLive = !!chosen && chosen === shop.cover_url;

  return (
    <div className="aiBox">
      <button className="btnSm ai" type="button" disabled={busy || left === 0} onClick={run}>
        ✨ {busy ? t('aiBusy') : photo ? t('aiEnhance') : t('aiGenerate')}
      </button>
      {usage && <p className="hint small">{t('aiUsage')} {usage.used} / {usage.quota}</p>}
      {error && <p className="err">{error}</p>}

      {busy && (
        <div className="aiGrid" aria-hidden="true">
          {[0, 1, 2].map((i) => <div key={i} className="skel" style={{ aspectRatio: '16 / 9' }} />)}
        </div>
      )}

      {images.length > 0 && (
        <>
          <p className="swNote" style={{ margin: '6px 0 0' }}>{t('aiLast')}</p>
          <div className="aiGrid">
            {images.map((src) => (
              <button key={src} type="button" aria-pressed={chosen === src} onClick={() => select(src)}>
                <img src={src} alt="" />
                {src === shop.cover_url && <span className="aiLive">✓</span>}
              </button>
            ))}
          </div>
          {chosen && (
            isLive
              ? <p className="hint small" style={{ textAlign: 'center' }}>✓ {t('aiIsLive')}</p>
              : <button className="cta" type="button" disabled={busy} onClick={apply}>{t('aiApply')}</button>
          )}
        </>
      )}
    </div>
  );
}