import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { AI_IMAGE_COST_USD, generateImage, type OutputImage } from '@/lib/ai/provider';
import { backgroundPrompt, comboKey, enhancePrompt, ENHANCE_MOODS, pickCombos, type BgCombo } from '@/lib/ai/prompts';
import { activeSeason } from '@/lib/season';
import type { Shop } from '@/lib/types';

export const runtime = 'nodejs';
export const maxDuration = 60; // генерація триває 10–30 секунд

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT || 50); // запобіжник на весь сервіс за добу
const MAX_PHOTO_BASE64 = 6_000_000;                            // ≈ 4,5 МБ фото

type Body = { mode?: 'generate' | 'enhance'; image?: string };
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// POST /api/ai/background — 3 варіанти фону: з нуля або покращене фото власника
export async function POST(req: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail('auth', 401);

  const body = (await req.json().catch(() => ({}))) as Body;
  const mode = body.mode === 'enhance' ? 'enhance' : 'generate';
  if (mode === 'enhance' && (typeof body.image !== 'string' || !body.image || body.image.length > MAX_PHOTO_BASE64)) {
    return fail('image', 400);
  }

  const { data: shop } = await supabase.from('shops')
    .select('id, business_type, primary_color, season, timezone, city')
    .eq('owner_id', user.id).maybeSingle<Pick<Shop, 'id' | 'business_type' | 'primary_color' | 'season' | 'timezone' | 'city'>>();
  if (!shop) return fail('noshop', 404);

  const admin = createAdminClient();

  // Запобіжник витрат: не більше DAILY_LIMIT генерацій на весь сервіс за добу
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const { count } = await admin.from('ai_generations').select('id', { count: 'exact', head: true }).gte('created_at', since);
  if ((count ?? 0) >= DAILY_LIMIT) return fail('daily', 503);

  // Що саме малюємо
  const season = activeSeason(shop.season, shop.timezone);
  let prompts: string[];
  let params: Record<string, unknown>;
  if (mode === 'generate') {
    // Комбінації, які вже є в інших майстерень цього міста, пропускаємо
    const used = new Set<string>();
    if (shop.city) {
      const { data: rows } = await admin.from('ai_generations')
        .select('params').eq('kind', 'background').eq('status', 'done')
        .eq('city', shop.city.trim().toLowerCase()).neq('shop_id', shop.id).limit(500);
      for (const r of rows ?? []) for (const c of ((r.params as { combos?: BgCombo[] })?.combos ?? [])) used.add(comboKey(c));
    }
    const combos = pickCombos(shop.business_type, randomUUID(), used);
    prompts = combos.map((c) => backgroundPrompt(c, shop.primary_color, season));
    params = { combos, season };
  } else {
    prompts = ENHANCE_MOODS.map((m) => enhancePrompt(m, shop.primary_color));
    params = { moods: ENHANCE_MOODS };
  }

  // Перевірка ліміту майстерні й запис «в процесі» (функція в базі, від імені власника)
  const { data: genId, error: startErr } = await supabase.rpc('ai_start', {
    p_shop: shop.id, p_kind: 'background', p_mode: mode, p_params: params,
  });
  if (startErr) {
    const m = startErr.message;
    return fail(m.includes('quota') ? 'quota' : m.includes('busy') ? 'busy' : 'start', m.includes('quota') ? 429 : 409);
  }
  const id = genId as string;

  // Три картинки паралельно
  const input = mode === 'enhance' ? { mime: 'image/jpeg', base64: body.image! } : undefined;
  const results = await Promise.allSettled(prompts.map((prompt) => generateImage({ prompt, image: input, aspect: '16:9' })));
  const ok = results.filter((r): r is PromiseFulfilledResult<OutputImage> => r.status === 'fulfilled').map((r) => r.value);
  const errors = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected').map((r) => String(r.reason?.message ?? r.reason));
  if (errors.length) console.error('[ai] background errors:', errors);

  // Зберігаємо в сховище: branding/<shop>/gen/<id>-<n>.png
  const paths: string[] = [];
  for (const [i, img] of ok.entries()) {
    const ext = img.mime.includes('jpeg') ? 'jpg' : img.mime.includes('webp') ? 'webp' : 'png';
    const path = `${shop.id}/gen/${id}-${i}.${ext}`;
    const { error } = await admin.storage.from('branding').upload(path, img.bytes, { contentType: img.mime, upsert: true, cacheControl: '31536000' });
    if (!error) paths.push(path);
    else console.error('[ai] upload error:', error.message);
  }

  // Якщо не вийшло жодної картинки — статус failed, і спроба не рахується в ліміт
  await admin.from('ai_generations').update({
    status: paths.length ? 'done' : 'failed',
    images: paths,
    cost_usd: ok.length * AI_IMAGE_COST_USD,
    error: errors.length ? errors.join(' | ').slice(0, 1000) : null,
    finished_at: new Date().toISOString(),
  }).eq('id', id);

  if (!paths.length) return fail('ai', 502);
  const urls = paths.map((p) => admin.storage.from('branding').getPublicUrl(p).data.publicUrl);
  return NextResponse.json({ images: urls });
}