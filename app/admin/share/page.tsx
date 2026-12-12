import { Section } from '../Section';
import { QrCard } from '../_share/QrCard';

// /admin/share — розділ «QR і посилання»: те, що власник роздає клієнтам
export default function SharePage() {
  return (
    <Section title="navShare" hint="hintShare">
      <div style={{ height: 16 }} />
      <QrCard />
    </Section>
  );
}