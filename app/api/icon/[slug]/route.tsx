import { ImageResponse } from 'next/og';
import { createClient } from '@/lib/supabase/server';
import { initials } from '@/lib/format';

// Іконка за замовчуванням (якщо логотипу ще немає): ініціали на кольорі майстерні
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: shop } = await supabase.from('shops').select('name, primary_color').eq('slug', slug).maybeSingle();
  const name = shop?.name ?? 'ZapisAuto';
  const color = shop?.primary_color ?? '#F2B705';

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: color, color: '#16191C', fontSize: 220, fontWeight: 700 }}>
        {initials(name)}
      </div>
    ),
    { width: 512, height: 512, headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
