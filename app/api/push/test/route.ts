import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { sendToShop } from '@/lib/push';

export const runtime = 'nodejs';

// POST /api/push/test — тестове сповіщення власнику на всі його пристрої
export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'auth' }, { status: 401 });

  const { data: shop } = await supabase.from('shops').select('id, name').eq('owner_id', user.id).maybeSingle();
  if (!shop) return NextResponse.json({ error: 'noshop' }, { status: 404 });

  try {
    const res = await sendToShop(shop.id, {
      title: `🔔 ${shop.name}`,
      body: 'Сповіщення працюють! / Powiadomienia działają!',
      url: '/admin',
      tag: 'test',
    });
    return NextResponse.json(res);
  } catch (e) {
    console.error('[push] test', e);
    return NextResponse.json({ error: 'config' }, { status: 500 });
  }
}