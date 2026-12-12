import Link from 'next/link';

export default function Home() {
  return (
    <div className="page">
      <main className="app" style={{ paddingBlock: 40 }}>
        <h1>ZapisAuto</h1>
        <p className="hint">Rezerwacja online dla warsztatów, myjni i detailingu.</p>
        <div style={{ height: 20 }} />
        <Link className="cta" href="/login">Panel warsztatu</Link>
      </main>
    </div>
  );
}
