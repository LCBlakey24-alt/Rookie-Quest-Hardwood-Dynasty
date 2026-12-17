import { createContext, useContext } from 'react';
import { currencyFor, type CurrencyChoice } from '../game/currency';
import type { LeagueKey } from '../data/competitions';

export const CurrencyContext = createContext<CurrencyChoice>('league');
export function useCurrency(league?: LeagueKey) {
  return currencyFor(useContext(CurrencyContext), league);
}
