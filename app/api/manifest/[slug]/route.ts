import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// PWA-маніфест окремо для кожної майстерні: своя назва, колір та іконка на телефоні
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: shop } = await supabase
    .from('shops').select('slug, name, primary_color, bg_color, logo_url').eq('slug', slug).maybeSingle();
  if (!shop) return new NextResponse('Not found', { status: 404 });

  const icon = (size: number) => `/api/icon/${shop.slug}?s=${size}`;   // завжди PNG потрібного розміру
  return NextResponse.json(
    {
      name: shop.name,
      short_name: shop.name.slice(0, 12),
      id: `/${shop.slug}`,
      start_url: `/${shop.slug}`,
      scope: `/${shop.slug}`,
      display: 'standalone',
      background_color: shop.bg_color ?? '#E9ECEE',
      theme_color: shop.primary_color,
      icons: [
        { src: icon(192), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: icon(512), sizes: '512x512', type: 'image/png', purpose: 'any' },
      ],
    },
    { headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=300' } },
  );
}
