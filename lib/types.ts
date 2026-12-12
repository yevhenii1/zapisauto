export type Lang = 'pl' | 'uk' | 'ru';
export type Parts = 'shop' | 'own';
export type BusinessType = 'sto' | 'tires' | 'wash' | 'detailing' | 'diagnostics';
export type Season = 'off' | 'auto' | 'winter' | 'spring' | 'summer' | 'autumn';
export type BrandFont = 'russo' | 'oswald' | 'montserrat' | 'exo2';

export interface Shop {
  id: string;
  slug: string;
  name: string;
  address: string | null;
  phone: string | null;
  maps_url: string | null;
  logo_url: string | null;
  primary_color: string;
  bg_color: string | null;
  timezone: string;
  stations: number;
  buffer_min: number;
  min_notice_hours: number;
  max_days_ahead: number;
  business_type: BusinessType;
  city: string | null;
  cover_url: string | null;
  season: Season;
  season_service_id: string | null;
  brand_font: BrandFont | null;
}

export interface Service {
  id: string;
  shop_id: string;
  name: string;
  duration_min: number;
  price_from: number | null;
  asks_parts: boolean;
  position: number;
  active: boolean;
}

export interface Visit {
  id: string;
  status: 'confirmed' | 'cancelled' | 'no_show' | 'done';
  cancelled_by: 'client' | 'shop' | null;
  starts_at: string;
  ends_at: string;
  service_name: string;
  parts: Parts | null;
  comment: string | null;
  customer_name: string;
  lang: Lang;
  can_cancel: boolean;
  min_notice_hours: number;
  shop: Pick<Shop, 'slug' | 'name' | 'address' | 'phone' | 'maps_url' | 'logo_url' | 'primary_color' | 'bg_color' | 'timezone'>;
}

// Публічні поля майстерні, які бачить клієнт
export const SHOP_PUBLIC_FIELDS =
  'id, slug, name, address, phone, maps_url, logo_url, primary_color, bg_color, timezone, stations, buffer_min, min_notice_hours, max_days_ahead, business_type, city, cover_url, season, season_service_id, brand_font';

  // Запис у панелі власника
export interface Booking {
  id: string;
  service_name: string;
  starts_at: string;
  ends_at: string;
  station: number;
  customer_name: string;
  customer_phone: string;
  comment: string | null;
  parts: Parts | null;
  lang: Lang;
  source: 'online' | 'manual';
  status: 'confirmed' | 'cancelled' | 'no_show' | 'done';
  cancelled_by: 'client' | 'shop' | null;
}
export const BOOKING_FIELDS =
  'id, service_name, starts_at, ends_at, station, customer_name, customer_phone, comment, parts, lang, source, status, cancelled_by';

// Заблоковані години (обід, перерва)
export interface TimeBlock {
  id: string;
  starts_at: string;
  ends_at: string;
  reason: string | null;
}

// ---------- Чат ----------
export type ChatSender = 'client' | 'shop';

// Розмова (для панелі власника)
export interface Conversation {
  id: string;
  shop_id: string;
  booking_id: string | null;
  client_name: string;
  client_phone: string;
  lang: Lang;
  last_message_at: string;
  last_preview: string | null;
  last_from: ChatSender | null;
  unread_owner: number;
  created_at: string;
}
export const CONVERSATION_FIELDS =
  'id, shop_id, booking_id, client_name, client_phone, lang, last_message_at, last_preview, last_from, unread_owner, created_at';

// Повідомлення
export interface ChatMessage {
  id?: number;
  sender: ChatSender;
  body: string;
  created_at: string;
}

// Що бачить клієнт (відповідь функції chat_get)
export interface ClientChat {
  shop: { slug: string; name: string; logo_url: string | null; phone: string | null; primary_color: string; bg_color: string | null };
  booking: { service_name: string; starts_at: string; status: string } | null;
  client_name: string;
  messages: { sender: ChatSender; body: string; at: string }[];
}