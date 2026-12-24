import type { LeagueKey } from '../data/competitions';

// Career balances and simulation rules keep their original integer scale.
// Fixed game rates, in hundredths per pound, apply only at the UI boundary.
export const currencies = {
  GBP: ['British pound', '£', 100],
  USD: ['US dollar', '$', 125],
  EUR: ['Euro', '€', 115],
  CAD: ['Canadian dollar', 'C$', 175],
  AUD: ['Australian dollar', 'A$', 195],
  NZD: ['New Zealand dollar', 'NZ$', 220],
  BRL: ['Brazilian real', 'R$', 700],
  ARS: ['Argentine peso', 'AR$', 175000],
  TRY: ['Turkish lira', '₺', 5500],
  JPY: ['Japanese yen', '¥', 19500],
  CNY: ['Chinese yuan', 'CN¥', 900],
  KRW: ['South Korean won', '₩', 180000],
} as const;

export type CurrencyCode = keyof typeof currencies;
export type CurrencyChoice = 'league' | CurrencyCode;
export const currencyCodes = Object.keys(currencies) as CurrencyCode[];
export function currencyChoice(value: unknown): CurrencyChoice {
  return typeof value === 'string' && Object.hasOwn(currencies, value) ? value as CurrencyCode : 'league';
}

const local: Record<LeagueKey, CurrencyCode> = {
  BSBL: 'GBP', NABL: 'USD', ECL: 'EUR', IBL: 'EUR', IB2: 'EUR',
  FPL: 'EUR', GBL: 'EUR', IPL: 'EUR', TSL: 'TRY', LPL: 'EUR', HBL: 'EUR',
  BPL: 'BRL', APL: 'ARS', OPS: 'AUD', JPL: 'JPY', CPL: 'CNY', KPL: 'KRW',
};

const whole = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 });
const fractional = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function formatter(code: CurrencyCode) {
  const [name, symbol, rate] = currencies[code];
  const convert = (amount: number) => Math.round(amount * rate) / 100;
  const exact = (value: number) => {
    const amount = Math.abs(convert(value));
    return (value < 0 ? '-' : '') + symbol + (Number.isInteger(amount) ? whole : fractional).format(amount);
  };
  const compact = (value: number) => {
    const amount = Math.abs(convert(value));
    const prefix = (value < 0 ? '-' : '') + symbol;
    if (amount >= 1e9) return prefix + (amount / 1e9).toFixed(1) + 'bn';
    if (amount >= 1e6) return prefix + (amount / 1e6).toFixed(1) + 'm';
    if (amount >= 1000 && amount % 1000 === 0) return prefix + (amount / 1000) + 'k';
    return exact(value);
  };
  // Reject non-representable wages. Never round a bid across a signing limit.
  const fromInput = (entered: number) => {
    const base = Math.round(entered * 100 / rate);
    return Number.isSafeInteger(base) && convert(base) === entered ? base : NaN;
  };
  // Board letters are stored in pounds. A December 2026 candidate wrote "12,000 FU" outside Britain,
  // on the same scale. Only format either for display.
  const boardLetter = (text: string) => text.replace(/£(\d[\d,]*)|(\d[\d,]*) FU\b/g,
    (_, pounds: string | undefined, units: string | undefined) => exact(Number((pounds ?? units ?? '0').replaceAll(',', ''))));
  return { code, name, symbol, convert, fromInput, exact, compact, boardLetter };
}

const formats = new Map(currencyCodes.map(code => [code, formatter(code)]));
export function currencyFor(choice: CurrencyChoice, league: LeagueKey = 'BSBL') {
  return formats.get(choice === 'league' ? local[league] : choice)!;
}
