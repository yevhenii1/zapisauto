import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { themeVars } from '@/lib/format';
import type { Shop } from '@/lib/types';
import { Onboarding } from './Onboarding';
import { AdminShell } from './AdminShell';

export const dynamic = 'force-dynamic';


// Панель можна встановити на телефон як застосунок (потрібно для push-сповіщень на iPhone)
export const metadata: Metadata = {
  title: 'ZapisAuto — panel',
  manifest: '/admin.webmanifest',
  appleWebApp: { capable: true, title: 'ZapisAuto', statusBarStyle: 'black-translucent' },
  icons: { apple: '/icons/admin-180.png' },
};
export const viewport: Viewport = { themeColor: '#16191C' };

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