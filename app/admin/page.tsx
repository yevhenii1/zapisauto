import { Section } from './Section';
import { BookingsBoard } from './_bookings/BookingsBoard';

// /admin — розділ «Записи»
export default function BookingsPage() {
  return (
    <Section title="navBookings" hint="hintBookings">
      <BookingsBoard />
    </Section>
  );
}