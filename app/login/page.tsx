'use client';
import { useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';
import { useLang } from '@/lib/i18n';
import { LangSwitch } from '@/components/LangSwitch';

// Вхід власника за посиланням на email (без пароля)
export default function LoginPage() {
  const { t } = useLang();
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setState('sending');
    const site = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    const { error } = await createClient().auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: `${site}/auth/callback?next=/admin` },
    });
    setState(error ? 'error' : 'sent');
  }

  return (
    <div className="page">
      <main className="app" style={{ paddingBottom: 32 }}>
        <LangSwitch />
        <h1>{t('loginT')}</h1>
        <p className="hint">{t('loginP')}</p>
        {state === 'sent' ? (
          <p className="card" style={{ marginTop: 20 }}>{t('linkSent')}</p>
        ) : (
          <form onSubmit={submit}>
            <label className="lbl" htmlFor="email">{t('email')}</label>
            <input className="field" id="email" type="email" autoComplete="email" required
                   value={email} onChange={(e) => setEmail(e.target.value)} />
            {state === 'error' && <p className="err">{t('loginErr')}</p>}
            <div style={{ height: 16 }} />
            <button className="cta" type="submit" disabled={state === 'sending'}>
              {state === 'sending' ? t('sending') : t('sendLink')}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
