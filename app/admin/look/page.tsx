'use client';
import { useAdminT } from '@/lib/admin-i18n';
import { LogoutButton } from '@/components/LogoutButton';
import { Section } from '../Section';
import { InfoCard } from '../_look/InfoCard';
import { LogoCard } from '../_look/LogoCard';
import { CoverCard } from '../_look/CoverCard';
import { ColorsCard } from '../_look/ColorsCard';
import { QrCard } from '../_share/QrCard';
import { SeasonCard } from '../_look/SeasonCard';


// /admin/look — розділ «Вигляд»
export default function LookPage() {
  const t = useAdminT();
  return (
    <Section title="navLook" hint="hintLook">
      <h3 className="subT">{t('infoT')}</h3>
      <InfoCard />

      <h3 className="subT">{t('logoT')}</h3>
      <LogoCard />
      
      <h3 className="subT">{t('coverT')}</h3>
      <CoverCard />

      <h3 className="subT">{t('colorsT')}</h3>
      <ColorsCard />
      
      <h3 className="subT">{t('seasonT')}</h3>
      <SeasonCard />

      <h3 className="subT">{t('qrT')}</h3>
      <QrCard />

      <h3 className="subT">{t('accountT')}</h3>
      <LogoutButton />
    </Section>
  );
}