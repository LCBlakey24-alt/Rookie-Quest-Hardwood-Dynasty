import { createContext, useContext } from 'react';
import type { SponsorId } from '../data/sponsors';
import type { Held } from '../game/kitPlacement';

/** The places each club has sold, and who brings the replays you watch. Drawings read it, and nothing here changes a match. */
export type PartnerDeals = { clubs: Record<string, Held>; replays?: SponsorId };
const nothing: Held = {};
export const PartnerDealsContext = createContext<PartnerDeals>({ clubs: {} });
export const useHeld = (clubId: string) => useContext(PartnerDealsContext).clubs[clubId] ?? nothing;
export const useReplayPartner = () => useContext(PartnerDealsContext).replays;
