import { createClient } from '@supabase/supabase-js';

// Клієнт із секретним ключем: обходить RLS. ЛИШЕ для серверного коду (app/api/…).
// Ключ без префікса NEXT_PUBLIC_, тому в браузер він не потрапить.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('SUPABASE_SECRET_KEY is not set');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}