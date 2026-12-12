import { Section } from '../Section';
import { ServicesList } from '../_services/ServicesList';

// /admin/services — розділ «Послуги»
export default function ServicesPage() {
  return (
    <Section title="navServices" hint="hintServices">
      <ServicesList />
    </Section>
  );
}