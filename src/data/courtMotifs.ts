// The figures painted on club floors. Each one fills a box 24 by 24 and repeats sideways without a gap, so the same figure can
// run along the edge of the court, sit in the key or be drawn large across the boards. All of them were drawn for this game.

const star = 'M12 1L14.7 8.6L22.8 8.8L16.4 13.7L18.7 21.5L12 16.9L5.3 21.5L7.6 13.7L1.2 8.8L9.3 8.6Z';

export const courtMotifs = {
  tide: { name: 'Waves', path: 'M0 7Q6 2 12 7T24 7V11.5Q18 16.5 12 11.5T0 11.5ZM0 16.5Q6 11.5 12 16.5T24 16.5V21Q18 26 12 21T0 21Z' },
  peaks: { name: 'Peaks', path: 'M0 24L12 3L24 24H17.5L12 14L6.5 24ZM10 24L12 20.4L14 24Z' },
  walls: { name: 'Towers', path: 'M3 2H7.5V6H10V2H14V6H16.5V2H21V11H18V22H14.4V17A2.4 2.4 0 0 0 9.6 17V22H6V11H3Z' },
  tread: { name: 'Steel tread', path: 'M2 9L9 2L11 4L4 11ZM15 2L22 9L20 11L13 4ZM4 13L11 20L9 22L2 15ZM20 13L22 15L15 22L13 20Z' },
  rails: { name: 'Rails', path: 'M0 5H24V8H0ZM0 16H24V19H0ZM4 2H8V5H4ZM4 8H8V16H4ZM4 19H8V22H4ZM16 2H20V5H16ZM16 8H20V16H16ZM16 19H20V22H16Z' },
  stars: { name: 'Stars', path: star },
  bolts: { name: 'Lightning', path: 'M14 1L3 13.5H10.5L7.5 23L21 9.5H13Z' },
  flames: { name: 'Flames', path: 'M0 24Q0 13 6 8Q5.5 14 8.5 15Q8 7 14 1Q14 8 18 11.5Q20 13.5 20 16.5Q21.5 15 21.5 12Q24 16 24 24Z' },
  wings: { name: 'Feathers', path: 'M1 21Q3 5 23 2Q19 6 14 7Q18 8 20 8Q16 12 10 12Q13 13.5 16 13Q11 18 5 17Z' },
  claws: { name: 'Claw marks', path: 'M2 23Q5 12 8 1Q9 13 5 23ZM9.5 23Q12.5 12 15.5 1Q16.5 13 12.5 23ZM17 23Q20 12 23 1Q24 13 20 23Z' },
  leaves: { name: 'Leaves', path: 'M11.3 23V15Q3 13 4 3Q11 5 12 12Q13 5 20 3Q21 13 12.7 15V23Z' },
  tiles: { name: 'Tiles', path: 'M12 1L15.2 4.2H19.8V8.8L23 12L19.8 15.2V19.8H15.2L12 23L8.8 19.8H4.2V15.2L1 12L4.2 8.8V4.2H8.8ZM12 7.5L7.5 12L12 16.5L16.5 12Z' },
  compass: { name: 'Compass points', path: 'M12 0L14.6 9.4L24 12L14.6 14.6L12 24L9.4 14.6L0 12L9.4 9.4ZM4 4L8.4 6.4L6.4 8.4ZM20 4L17.6 8.4L15.6 6.4ZM20 20L15.6 17.6L17.6 15.6ZM4 20L6.4 15.6L8.4 17.6Z' },
  gears: { name: 'Gears', path: 'M10 1H14L14.6 4.4L17 5.4L19.8 3.4L22.6 6.2L20.6 9L21.6 11.4H23V15L20.6 15.4L19.6 17.8L21 20.4L18.2 22.6L16 21L13.6 22V23H10V22L7.6 21L5 22.6L2.4 20L4 17.6L3 15.2L1 15V11L3 10.4L4 8L2.4 5.6L5.2 3L7.6 4.8L9.6 4ZM12 8.6A4 4 0 1 0 12 16.6A4 4 0 1 0 12 8.6Z' },
  beams: { name: 'Beams', path: 'M10.6 24L0 9V3.5L11.2 24ZM11.4 24L6 0H10.6L12 24ZM12.6 24L13.4 0H18L12.6 24ZM12.8 24L24 3.5V9L13.4 24Z' },
  weave: { name: 'Weave', path: 'M0 2H10V10H0ZM14 0H22V10H14ZM2 14H10V24H2ZM14 14H24V22H14Z' },
  scales: { name: 'Scales', path: 'M1 1H23V2.5A11 9.5 0 0 1 1 2.5ZM0 13H11V14A11 9.5 0 0 1 0 23.5ZM24 13H13V14A11 9.5 0 0 0 24 23.5Z' },
  lances: { name: 'Lances', path: 'M0 24L9 0H15L6 24ZM12 24L21 0H24V3L16 24Z' },
} as const;
export type CourtMotif = keyof typeof courtMotifs;
export const motifKeys = Object.keys(courtMotifs) as CourtMotif[];

/** What a nickname looks like in paint. The beginnings of words, without accents, in every language the leagues use. The first
 *  line that fits wins, but a longer fit beats a shorter one. A club that fits none still gets a figure of its own from its place in the world. */
const readings: readonly (readonly [CourtMotif, string])[] = [
  ['bolts', 'lightning|bolt|relampago|strele|saules strele|hyperdrive|overdrive|airwave|neon|radist|rapid'],
  ['flames', 'blaze|fire|flame|torch|lumbre|fornaci|mesale|atesi|dadouchoi|brass|burn|inferno|phoenix|fanfare|borazan|milong'],
  ['scales', 'dragon|zmaji|panlong|haetae|humpback|ballena|yacare|triton|serpent|shark|cobra'],
  ['stars', 'star|comet|astre|orbita|satelit|destello|mondfahr|himmels|skybolt|cosmo|galax|nova|monument|muse|victoire|gilded|rheinstern|rainha|north star'],
  ['beams', 'beacon|faro|guardiani del faro|light|harborlight|glow|night'],
  ['tide', 'wave|tide|riptide|iron tide|king tide|marea|marejada|dalga|bangolauz|surge|gulf|strait|current|whitecap|breaker|ocean|river|lake|isar|fogline|bruma|alisio|poniente|conflu|ruzgar|crosswind|typhoon|northwind|tramuntana|spirit|moorlicht'],
  ['peaks', 'summit|cumbre|pico|canyon|bluff|never|snow|frost|sky pass|mountain|travert|ceniza|mirage|glacier|mirante|apex|ice|storm|giant|goldrush'],
  ['walls', 'knight|castel|torre|centinel|fortress|festung|bastion|battlement|pyrgoi|kastrin|frouroi|hisar|gate|alamo|guard|wache|torw|sentinel|vigie|vigia|atalaya|warden|farofylak|sargyba|tower|king|crown|hoplit|coastwatch|lookout|jade guard|red gate|marsh guard|crimson guard|campanar'],
  ['lances', 'lancer|ginete|corcel|chevalier|araldi|alfieri|arquero|outrider|outlaw|spear|bladesmith|archer|sauklia|cuchilla|tropeiro|musk|razzi|roketler|foguete'],
  ['rails', 'rail|switchback|transit|locomot|riel|train|viadu|gefyres|pontieri|brucken|spire|launch|liftoff|skyrail|steamer'],
  ['compass', 'navigat|compass|pusula|boussole|rumbo|wayfind|pionn|pioneer|caminant|embarcad|windjam|starboard|voyag|candango|diastima|elblots'],
  ['gears', 'zahnrad|mecano|rivet|taller|propulsor|crank|gear|engine|saatci|clock|works|district|spirals|motor'],
  ['tread', 'steel|forg|foundry|forj|hammer|martillo|acero|stahl|schmied|hofschmied|fondit|fundid|demirci|zaizdr|metal|herrero|ferreir|fouder|sidirourg|chalkeis|crisol|alloy|iron|dokum|smith|ours de fer|titan'],
  ['wings', 'flight|wing|stonewing|halcon|falchi|eagle|swan|grands-ducs|eisvogel|neckarkran|hafenmow|kranich|marti|gallos?|coruja|garca|carcara|kanat|hawk|finch|lark|skylark|goshawk|vencejo|aviador|milano|birds?|chantecl|alati|leoni alati|peristeri|skliaut|firetail'],
  ['claws', 'fox|lion|sandstone lion|lowen|bear|bamboo bear|ours|hound|shore hound|wolf|wolves|tiger|onca|fauve|sanglier|gargola|shisa|prowler|cat|panther|marsh'],
  ['leaves', 'evergreen|redwood|oak|bamboo|willow|sakura|blossom|kapok|red kapok|espiga|harvest|cepa|vendang|asma|sakny|girinink|patio|keystone|amber|jade|salin|termas'],
  ['tiles', 'azulejo|mosaic|marble|portic|arch|potter|cantera|cantero|tesser|stein|portal|kamares|stone|artigian|tile|poet'],
  ['weave', 'silk|spindle|seda|weav|loom|dock|darsena|astiller|harbour|harbor|liman|moin|molin|muhl|anemomyl|acena|mill'],
];

export const plainWord = (words: string) => words.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/ł/g, 'l').toLowerCase();
/** The figure a club's nickname asks for, if there is one. */
export function readMotif(nickname: string): CourtMotif | undefined {
  const words = plainWord(nickname);
  let best: CourtMotif | undefined, length = 0;
  for (const [motif, stems] of readings) {
    const found = new RegExp(`(?:^|[\\s-])(${stems.split('|').sort((a, b) => b.length - a.length).join('|')})`).exec(words)?.[1].length ?? 0;
    if (found > length) [best, length] = [motif, found];
  }
  return best;
}
