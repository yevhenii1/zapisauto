'use client';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useAdminT } from '@/lib/admin-i18n';
import { useShop } from '../ShopContext';

// QR-код сторінки запису: показати, завантажити для друку, скопіювати посилання
export function QrCard() {
  const shop = useShop();
  const t = useAdminT();
  const [url, setUrl] = useState('');
  const [qr, setQr] = useState('');
  const [copied, setCopied] = useState(false);

  // Адреса сайту: з .env.local (на Vercel — ваш домен), інакше поточна адреса браузера
  useEffect(() => {
    const site = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    const pageUrl = `${site.replace(/\/$/, '')}/${shop.slug}`;
    setUrl(pageUrl);
    QRCode.toDataURL(pageUrl, { width: 1024, margin: 2, errorCorrectionLevel: 'M' }).then(setQr);
  }, [shop.slug]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* старі браузери: посилання видно текстом, його можна виділити */ }
  }

  return (
    <div className="card">
      <div className="qr">
        <div className="qrBox">{qr && <img src={qr} alt={`QR ${url}`} />}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <code className="qrUrl">{url}</code>
          <p className="hint small" style={{ marginTop: 6 }}>{t('qrHint')}</p>
        </div>
      </div>
      <div className="stack" style={{ marginTop: 12 }}>
        <a className="cta" href={qr || undefined} download={`qr-${shop.slug}.png`}>{t('downloadQr')}</a>
        <div className="row2">
          <button className="btnSm" type="button" onClick={copy}>{copied ? `✓ ${t('copied')}` : t('copyLink')}</button>
          <a className="btnSm" style={{ textAlign: 'center', textDecoration: 'none', color: 'var(--ink)' }}
             href={`/${shop.slug}`} target="_blank" rel="noopener">{t('openPage')}</a>
        </div>
      </div>
    </div>
  );
}