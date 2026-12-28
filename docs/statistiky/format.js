const whole = new Intl.NumberFormat('sk-SK', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('sk-SK', { notation: 'compact', maximumFractionDigits: 1 });
const tenth = new Intl.NumberFormat('sk-SK', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const plural = new Intl.PluralRules('sk-SK');
const shortDate = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const numericDate = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' });
const middleDate = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const shortMonth = new Intl.DateTimeFormat('sk-SK', { month: 'short', timeZone: 'UTC' });
const month = new Intl.DateTimeFormat('sk-SK', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const localDate = new Intl.DateTimeFormat('sk-SK', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Prague' });
const localTime = new Intl.DateTimeFormat('sk-SK', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Prague' });

export const number = (value) => whole.format(value);
export const axisNumber = (value, top) => (top < 1e5 ? whole : compact).format(value);
export const decimal = (value) => tenth.format(value);
export const noun = (count, one, few, many) => ({ one, few })[plural.select(Math.round(count))] ?? many;
export const counted = (count, ...forms) => `${number(count)}\u00a0${noun(count, ...forms)}`;

export const day = (value) => shortDate.format(value * 864e5);
export const numericDay = (value) => numericDate.format(value * 864e5);
export const dayAndMonth = (value) => middleDate.format(value * 864e5);
export const fullDay = (value) => longDate.format(value * 864e5);
export const monthOf = (value) => month.format(value * 864e5);
export const monthTick = (value) => {
  const date = new Date(value * 864e5);
  return date.getUTCMonth() ? shortMonth.format(date) : String(date.getUTCFullYear()); // január označuje rok
};
export const today = () => Date.parse(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague' }).format()) / 864e5;
export const moment = (time) => `${localDate.format(time)} o ${localTime.format(time)}`;

export function duration(seconds) {
  if (seconds < 59.95) return `${decimal(seconds)}\u00a0s`;
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}\u00a0min ${total % 60}\u00a0s`;
}

export function longTime(seconds) {
  const minutes = Math.round(seconds / 60);
  return minutes < 90 ? counted(minutes, 'minúta', 'minúty', 'minút') : counted(Math.round(minutes / 60), 'hodina', 'hodiny', 'hodín');
}

export const NAMES = { instagram: 'Instagram', shorts: 'Shorts', youtube: 'YouTube', tiktok: 'TikTok' };
