import type { LeagueEdition } from './leagueEdition';

export type SeriesLength = 3 | 5 | 7;
type Entry = {
  title: string; region: string; zone: string; season: string; games: number;
  entry: 'eight' | 'six-plus-four' | 'top-six' | 'oceania' | 'top-twelve' | 'top-sixteen' | 'japan';
  schedule?: 'korea' | 'china' | 'oceania' | 'japan' | 'four';
  lengths: readonly SeriesLength[];
  venues?: 'alternating' | 'japan';
  sources: readonly string[];
};
export const nationalFormats = {
  FPL: { title: 'French Premier League', region: 'France', zone: 'Europe', season: '2025–26', games: 30,
    entry: 'six-plus-four', lengths: [3,5,5], sources: ['https://cdn.lnb.fr/uploads/content-library/479223c18a91fadc3adbe1e7b95c62fb1aa326e3b8475544d53f41d55c95e5e6.pdf#page=8'] },
  GBL: { title: 'German Basketball League', region: 'Germany', zone: 'Europe', season: '2026–27', games: 34,
    entry: 'six-plus-four', lengths: [5,5,5], sources: ['https://www.easycredit-bbl.de/faqs-saison','https://easycredit-bbl.de/bbl/uber-uns'] },
  IPL: { title: 'Italian Premier League', region: 'Italy', zone: 'Europe', season: '2025–26', games: 30,
    entry: 'eight', lengths: [5,5,5], sources: ['https://www.legabasket.it/news/138009/date-lba-playoff-unipol-2026'] },
  TSL: { title: 'Türkiye Super League', region: 'Türkiye', zone: 'Europe', season: '2026–27', games: 30,
    entry: 'eight', lengths: [3,5,5], sources: ['https://www.tbf.org.tr/sitefiny-tbf-media/dokuman/C501A8C88D554440871463FE238691A3_basketbol-super-ligi-bsl-2026-2027-sezonu-statusu-ve-lig-siralamasi.pdf'] },
  LPL: { title: 'Lithuanian Premier League', region: 'Lithuania', zone: 'Europe', season: '2026–27', games: 36,
    entry: 'eight', schedule: 'four', lengths: [3,5,5], sources: ['https://lkl.lt/straipsniai/8966/paaiskejo-lkl-kuria-remia-betsson-naujojo-sezono-tvarkarastis'] },
  HBL: { title: 'Hellenic Basketball League', region: 'Greece', zone: 'Europe', season: '2026–27 clubs / prior title format', games: 26,
    entry: 'eight', lengths: [3,3,5], sources: ['https://temp.esake.gr/el/C24931EC','https://www.esake.gr/el/1C7A5E02',
      'https://www.eurohoops.net/el/heba-el/1866424/stoiximan-gbl-telos-ta-play-in-ke-ta-playout-tzampol-stis-4-oktovriou/'] },
  BPL: { title: 'Brazilian Premier League', region: 'Brazil', zone: 'Americas', season: '2026–27', games: 34,
    entry: 'top-sixteen', lengths: [5,5,5,5], sources: ['https://lnb.com.br/noticias/lnb-define-participantes-e-formato-da-temporada-2026-27-do-nbb-caixa/','https://lnb.com.br/noticias/nbb-caixa-2026-27-e-lancado-na-gavea-com-promessa-de-temporada-de-alto-nivel/'] },
  APL: { title: 'Argentine Premier League', region: 'Argentina', zone: 'Americas', season: '2026–27', games: 34,
    entry: 'top-twelve', lengths: [5,5,5,7],
    sources: ['https://basquetplus.com/articulo/lleg%C3%B3-la-gu%C3%ADa-oficial-de-la-liga-nacional-202627','https://basquetplus.com/liga-nacional-fechas-clave-temporada-26-27-temporada-regular-copa-playoffs?page=1'] },
  OPS: { title: 'Oceania Premier Series', region: 'Australia & New Zealand', zone: 'Oceania', season: '2026–27 schedule / NBL26 finals', games: 33,
    entry: 'oceania', schedule: 'oceania', lengths: [3,5], venues: 'alternating',
    sources: ['https://www.nbl.com.au/news/each-teams-biggest-game-of-nbl27-schedule','https://www.nbl.com.au/news/the-nbl26-finals-format-explained'] },
  KPL: { title: 'Korean Premier League', region: 'South Korea', zone: 'Asia', season: '2026–27', games: 54,
    entry: 'top-six', schedule: 'korea', lengths: [5,5,7], sources: ['https://knights.kbl.or.kr/rule/operation'] },
  CPL: { title: 'Chinese Premier League', region: 'China', zone: 'Asia', season: '2026–27', games: 46,
    entry: 'top-twelve', schedule: 'china', lengths: [3,5,5,7],
    sources: ['https://www.sport.gov.cn/n20001280/n20067662/n20067613/c30106244/content.html','https://sports.sina.cn/nba/other/2026-06-08/detail-iniasscq5538632.d.html','https://sports.sina.com.cn/basketball/nba/2026-08-27/doc-inipuiyp9104390.shtml'] },
  JPL: { title: 'Japan Premier League', region: 'Japan', zone: 'Asia', season: '2026–27', games: 60,
    entry: 'japan', schedule: 'japan', lengths: [3,3,5], venues: 'japan',
    sources: ['https://www.bleague.jp/regulation/?tab=3','https://www.bleague.jp/media_news/detail/id%3D616628'] },
} as const satisfies Record<string, Entry>;

export type NationalKey = keyof typeof nationalFormats;
export type NationalRulesId = `${Lowercase<NationalKey>}-world-v1`;
export const nationalKeys = Object.keys(nationalFormats) as NationalKey[];
export const nationalRulesId = (key: NationalKey) => `${key.toLowerCase()}-world-v1` as NationalRulesId;
export const nationalKeyForRules = (id: unknown) => nationalKeys.find((key) => nationalRulesId(key) === id);
/** Greece has since dropped its Play-In. A season begun under edition 1 still finishes with it. */
export const formatForNationalKey = (key: NationalKey, edition: LeagueEdition = 2): Entry =>
  key === 'HBL' && edition === 1 ? { ...nationalFormats.HBL, entry: 'six-plus-four' } : nationalFormats[key];
export const nationalHasPlayIn = (key: NationalKey, edition?: LeagueEdition) => ['six-plus-four', 'oceania'].includes(formatForNationalKey(key, edition).entry);
export const nationalCut = (key: NationalKey, edition?: LeagueEdition) => ({
  'six-plus-four': 10, 'top-six': 6, 'oceania': 6, 'top-twelve': 12, 'top-sixteen': 16, 'japan': 8, 'eight': 8,
}[formatForNationalKey(key, edition).entry]);
