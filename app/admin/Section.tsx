'use client';
import { useAdminT, type AdminKey } from '@/lib/admin-i18n';

// Заголовок розділу: велика назва і підказка, що тут робити
export function Section({ title, hint, children }: { title: AdminKey; hint: AdminKey; children?: React.ReactNode }) {
  const t = useAdminT();
  return (
    <section>
      <h2 style={{ fontSize: 26, marginBottom: 4 }}>{t(title)}</h2>
      <p className="hint">{t(hint)}</p>
      {children ?? <p className="card" style={{ marginTop: 16 }}>{t('soon')}</p>}
    </section>
  );
}