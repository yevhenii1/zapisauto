import { ImageResponse } from 'next/og';
import { createClient } from '@/lib/supabase/server';
import { initials } from '@/lib/format';

// Іконка застосунку СТО на телефоні клієнта (?s=180 | 192 | 512).
// Є логотип — кладемо його на квадрат кольору фону; немає — ініціали на фірмовому кольорі.
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const s = Number(new URL(req.url).searchParams.get('s'));
  const size = [180, 192, 512].includes(s) ? s : 512;

  const supabase = await createClient();
  const { data: shop } = await supabase.from('shops')
    .select('name, primary_color, bg_color, logo_url').eq('slug', slug).maybeSingle();
  const name = shop?.name ?? 'ZapisAuto';
  const color = shop?.primary_color ?? '#F2B705';

  return new ImageResponse(
    shop?.logo_url ? (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: shop.bg_color ?? '#FFFFFF' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={shop.logo_url} width={size * 0.8} height={size * 0.8} style={{ objectFit: 'contain' }} alt="" />
      </div>
    ) : (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: color, color: '#16191C', fontSize: size * 0.43, fontWeight: 700 }}>
        {initials(name)}
      </div>
    ),
    { width: size, height: size, headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
