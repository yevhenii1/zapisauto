import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { themeVars } from '@/lib/format';
import type { Visit } from '@/lib/types';
import { VisitView } from './VisitView';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false } };

type Props = {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<{ new?: string }>;
};

// Сторінка візиту за особистим посиланням: zapisauto.pl/<slug>/v/<token>
export default async function VisitPage({ params, searchParams }: Props) {
  const { slug, token } = await params;
  const { new: isNew } = await searchParams;
  if (!/^[a-f0-9]{32}$/.test(token)) notFound();

  const supabase = await createClient();
  const { data } = await supabase.rpc('get_visit', { p_token: token });
  const visit = data as Visit | null;
  if (!visit || visit.shop.slug !== slug) notFound();

  return (
    <div className="page" style={themeVars(visit.shop)}>
      <VisitView visit={visit} token={token} isNew={isNew === '1'} />
    </div>
  );
}
