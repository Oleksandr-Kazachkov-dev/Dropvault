import type { Category } from './api.ts';

export const CATEGORY_LABELS: Record<Category, string> = {
  currency_pack: 'Currency pack',
  skin: 'Skin',
  bundle: 'Bundle',
};

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

export const formatPrice = (cents: number) => money.format(cents / 100);

const dateTime = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));
