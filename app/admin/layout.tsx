import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { themeVars } from '@/lib/format';
import type { Shop } from '@/lib/types';
import { Onboarding } from './Onboarding';
import { AdminShell } from './AdminShell';

export const dynamic = 'force-dynamic';

// Спільна обгортка всіх сторінок /admin/...
// Немає входу → на /login. Немає майстерні → форма створення. Є → панель з меню.
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const { data: shop } = await supabase.from('shops').select('*').eq('owner_id', user.id).maybeSingle<Shop>();

  return (
        <div className="page admin" style={shop ? themeVars(shop) : undefined}>
      <main className="app" style={{ paddingBottom: 96 }}>
        {shop ? <AdminShell shop={shop}>{children}</AdminShell> : <Onboarding userId={user.id} />}
      </main>
    </div>
  );
}