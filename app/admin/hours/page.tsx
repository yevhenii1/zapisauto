'use client';
import { useAdminT } from '@/lib/admin-i18n';
import { Section } from '../Section';
import { WeekHours } from '../_hours/WeekHours';
import { RulesCard } from '../_hours/RulesCard';
import { DaysOff } from '../_hours/DaysOff';
import { Holidays } from '../_hours/Holidays';

// /admin/hours — розділ «Графік»: чотири блоки один під одним
export default function HoursPage() {
  const t = useAdminT();
  return (
    <Section title="navHours" hint="hintHours">
      <h3 className="subT">{t('weekT')}</h3>
      <WeekHours />

      <h3 className="subT">{t('rulesT')}</h3>
      <RulesCard />

      <h3 className="subT">{t('daysOffT')}</h3>
      <DaysOff />

      <h3 className="subT">{t('holidaysT')}</h3>
      <Holidays />
    </Section>
  );
}