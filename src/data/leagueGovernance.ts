import type { LeagueKey } from './competitions';

export type GovernanceReference = {
  authority: string;
  route: string;
  note: string;
  sources: readonly { label: string; url: string }[];
};

const nba = 'https://cms.nba.com/wp-content/uploads/sites/4/2024/06/NBA-Consitution-By-Laws-June-2024.pdf';
const acb = 'https://acb.com/es/liga/noticias/portal-de-transparencia-acb-139254';
const tbf = 'https://www.tbf.org.tr/sitefiny-tbf-media/dokuman/F7E5DB5C694346599623EA01010A8A71_basketbol-super-ligi-yonetim-esaslari-talimati.pdf';

export const leagueGovernance: Record<LeagueKey, GovernanceReference> = {
  BSBL: {
    authority: 'Top-flight league franchise process; a separate federation and club pathway sits below it.',
    route: 'Franchise admission is distinct from sporting promotion. The real second-tier pathway announced playoffs with home-nation leagues after its start-up period.',
    note: 'No verified top-flight vote threshold or automatic link from the second tier into the top flight.',
    sources: [
      { label: 'Liverpool franchise announcement', url: 'https://www.mandsbankarena.com/media-centre/latest-press-releases/2026-press-releases/super-league-basketball-brings-professional-basketball-back-to-liverpool/' },
      { label: 'Second-tier pathway', url: 'https://basketballengland.co.uk/news/british-championship-basketball---new-second-tier-british-league-announced' },
    ],
  },
  NABL: {
    authority: 'Members are represented by governors. The competition committee can recommend rule changes; governors can approve them.',
    route: 'An applicant names its city, undergoes league review and needs at least three-quarters of all governors to approve each prospective owner at the admission meeting.',
    note: 'Ordinary notified constitutional amendments also generally need three-quarters of all governors. That is not a universal threshold for every competition motion.',
    sources: [
      { label: 'NBA constitution (articles 4, 17–19)', url: nba },
      { label: 'Competition committee recommendation', url: 'https://pr.nba.com/nba-cup-semifinal-host-sites-coachs-challenge-rules/' },
      { label: 'Exploration is not admission', url: 'https://pr.nba.com/nba-board-of-governors-potential-expansion-las-vegas-seattle/' },
    ],
  },
  IBL: {
    authority: 'The professional clubs’ general assembly approves competition rules and internal regulations.',
    route: 'Sporting qualification from the lower tier is followed by admission checks. A cross-border club participates under the host competition’s rules.',
    note: 'Do not model a club vote as an alternative to financial and administrative eligibility.',
    sources: [{ label: 'ACB governance and rules', url: acb }, { label: 'ACB rulebook and federation agreement', url: 'https://www.acb.com/docs/descarga/pdf/transparencia/180724_normasinternasOK.pdf#page=121' }],
  },
  IB2: {
    authority: 'The Spanish federation sets the lower-tier competition framework; the professional league has its own entry conditions.',
    route: 'Sporting promotion and professional admission are separate steps.',
    note: 'Use the top-flight rules only for its side of the process, not as the constitution of the lower tier.',
    sources: [{ label: 'Federation and league interface', url: 'https://www.acb.com/docs/descarga/pdf/transparencia/180724_normasinternasOK.pdf#page=121' }],
  },
  ECL: {
    authority: 'The shareholders’ board puts forward plans; the general assembly can ratify the field, format, calendar and bylaw changes.',
    route: 'Continental participation can come through licences or wildcards. It is not domestic promotion.',
    note: 'Model different membership and participation rights, rather than assuming every entrant has an identical vote.',
    sources: [{ label: '2026–27 assembly decisions', url: 'https://mediacentre.euroleague.net/en/app/2/communication/communication/preview/24374' }, { label: 'Club licensing and wildcards', url: 'https://mediacentre.euroleague.net/en/app/2/communication/communication/preview/24354' }],
  },
  FPL: {
    authority: 'The professional league assembly has a weighted vote: top-tier members have two votes, second-tier members one, with federation and other stakeholder votes as well.',
    route: 'Sporting accession is subject to professional administrative and financial controls.',
    note: 'Do not assume the top division is the whole electorate.',
    sources: [
      { label: 'Assembly voting record, article 10', url: 'https://cdn.lnb.fr/uploads/content-library/2d172673b76b6b17c07e875226b73bff244311ccb74c8d05f8b3239fa1b70563.pdf#page=1' },
      { label: 'Rules for second-to-first division accession', url: 'https://cdn.lnb.fr/uploads/content-library/bc4f8822f25b5ad5ea9b385c77bd2034a574fb163e76d6b985512cad0539464d.pdf#page=12' },
    ],
  },
  GBL: {
    authority: 'The league company runs the competition under its licensing statute; shareholders decide whether to offer an unfilled place.',
    route: 'Sporting qualification plus a licence is the normal path. A vacant place can go through an additional process rather than entering automatically.',
    note: 'An extra place is discretionary, not an automatic promotion for the next team down.',
    sources: [{ label: '2026–27 BBL licence statute, §15', url: 'https://cms.easycredit-bbl.de/wp-content/uploads/2026/01/easyCredit-BBL-Lizenzstatut-2026_2027_280126.pdf#page=16' }],
  },
  IPL: {
    authority: 'The professional league has its statutes; the federation separately publishes club licensing regulations and handles formal relocation proceedings.',
    route: 'Separate sporting qualification from licences and from formal venue or city changes.',
    note: 'Do not infer an approval or a ballot threshold from a procedure merely being opened.',
    sources: [{ label: 'Professional league statutes', url: 'https://www.legabasket.it/la-lega/statuto' }, { label: 'Federation licences', url: 'https://fip.it/regolamenti/' }, { label: 'Federation relocation example', url: 'https://fip.it/consiglio-federale-straordinario-fip-avviato-liter-per-il-trasferimento-di-sede-della-vanoli-basket-da-cremona-a-roma/' }],
  },
  TSL: {
    authority: 'The league council includes club executives and makes recommendations to the federation board.',
    route: 'Clubs with sporting participation rights still apply and must satisfy registration conditions.',
    note: 'The council meets at least once per season. A recommendation is not final approval.',
    sources: [{ label: 'Federation management instructions, sections I–II', url: tbf }],
  },
  LPL: {
    authority: 'The league board decides on participation licences and has adopted changes to the competition format and regulations.',
    route: 'An invitation to the licensing process is separate from receiving a licence for the following season.',
    note: 'Use a licensing check before showing a new club as admitted.',
    sources: [{ label: '2026–27 participation rules', url: 'https://lkl.lt/failai-atsisiuntimui/lkl-nuostatai.pdf?v=1790610884#page=7' }, { label: 'Tauragė licensing decision', url: 'https://en.lkl.lt/straipsniai/8783/lkl-licencijos-kitam-sezonui-suteiktos-desimciai-komandu' }, { label: 'Board decision on format and regulations', url: 'https://lkl.lt/straipsniai/3129/lkl-valdyboje-priimti-sprendimai-del-cempionato-formato-minimalaus-biudzeto-didinimo-ir-nuostatu-pakeitimu' }],
  },
  HBL: {
    authority: 'The professional clubs’ assembly has approved licensing rules and proposed competition regulations to the federation and sports ministry.',
    route: 'Participation is checked against the licensing regulation rather than relying on final table position alone.',
    note: 'The precise rule-by-rule threshold and current admission conditions need checking before implementing votes.',
    sources: [{ label: 'League licensing assembly record', url: 'https://www.esake.gr/el/894B1D00?splitter_ActionViewTileset_offset=6&splitter_splitter_offset=450' }, { label: 'Federation referral example', url: 'https://www.esake.gr/el/FC707DC5' }],
  },
  BPL: {
    authority: 'The clubs’ league association has a statute and publishes assembly records and competition regulations.',
    route: 'There is a formal access division; the route up still needs the relevant season’s eligibility checked.',
    note: 'Do not hard-code a universal number of promoted clubs or a voting threshold without reading the applicable regulation.',
    sources: [{ label: 'Association statute and admission', url: 'https://lnb.com.br/institucional/estatuto-lnb/' }, { label: '2026–27 access division regulations', url: 'https://lnb.com.br/wp-content/uploads/2026/11/Regulamento-Liga-Ouro-2026-2027-Versao-final.pdf' }],
  },
  APL: {
    authority: 'The club association’s ordinary general assembly sets annual competition conditions under its published rules.',
    route: 'Sporting promotion from the second tier and transfer of a franchise are separate processes in association rules.',
    note: 'Verify the season-specific route and admission deadline rather than treating all moves as franchise sales.',
    sources: [{ label: 'Association statutes and competition rules', url: 'https://www.laliganacional.com.ar/uploadsarchivos/2324.rln.pdf' }, { label: 'General regulations and promotion', url: 'https://www.laliganacional.com.ar/uploadsarchivos/rln2425.pdf#page=18' }],
  },
  OPS: {
    authority: 'The league has a franchise-licensing process for its Australia and New Zealand competition.',
    route: 'Bids depend on a sustainable operation and an arena that meets league standards.',
    note: 'Public announcements describe licence decisions; the precise internal ballot rules are not verified here.',
    sources: [{ label: 'NBL licence and arena conditions', url: 'https://nbl.com.au/news/nbl-ready-for-canberra' }, { label: 'Expansion planning', url: 'https://www.nbl.com.au/news/new-teams-on-the-horizon-nbl-maps-expansion-plans' }],
  },
  KPL: {
    authority: 'The league board handles competition matters such as the cap and schedule. An extraordinary general meeting has dealt with admitting a new member.',
    route: 'Treat replacement membership as a formal admission decision, not sporting promotion.',
    note: 'Public examples do not establish a numerical vote threshold for every type of motion.',
    sources: [{ label: 'Official league chronology', url: 'https://knights.kbl.or.kr/intro/history' }, { label: 'Official admission example', url: 'https://www.kbl.or.kr/upfiles/ebook/2425_media_guidebook.pdf#page=12' }],
  },
  CPL: {
    authority: 'The league and national federation announced revised competition rules for 2026–27.',
    route: 'The two bottom top-flight clubs and the top two second-tier clubs enter a promotion/relegation playoff route, subject to the entry process.',
    note: 'Do not keep the Chinese top flight permanently closed or infer the shareholder vote required for an unrelated franchise decision.',
    sources: [{ label: 'National sports administration announcement', url: 'https://www.sport.gov.cn/n20001280/n20067662/n20067613/c30106244/content.html' }],
  },
  JPL: {
    authority: 'The league board reviews club licences and entry into divisions.',
    route: 'From 2026–27, sporting promotion and relegation are replaced by admission checks including attendance, turnover and venue standards.',
    note: 'Missing an arena standard can block a promoted-looking club even when it wins on court.',
    sources: [{ label: 'League reform and entry criteria', url: 'https://www.bleague.jp/new-bleague/' }, { label: 'Board licensing decisions', url: 'https://www.bleague.jp/news_detail/id%3D660278' }],
  },
};
