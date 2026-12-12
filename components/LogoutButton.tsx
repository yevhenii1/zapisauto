'use client';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { useAdminT } from '@/lib/admin-i18n';

export function LogoutButton() {
  const t = useAdminT();
  const router = useRouter();

  async function logout() {
    await createClient().auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return <button className="ghost" type="button" onClick={logout}>{t('logout')}</button>;
}