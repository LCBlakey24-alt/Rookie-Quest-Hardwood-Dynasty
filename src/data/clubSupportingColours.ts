import type { NationalKey } from './nationalFormats';
import type { CollegeTeam } from './collegeTeams';

// Secondary is the alternate jersey body. Trim connects the shorts, piping and front-office details.
const colours = {
  'Navy and brass': ['#182B49', '#D7AE60'],
  'Pine and ivory': ['#183F32', '#F2ECD8'],
  'Aubergine and lilac': ['#392341', '#D8B5ED'],
  'Graphite and coral': ['#242D36', '#FF927D'],
  'Claret and silver': ['#55213A', '#DDE3E8'],
  'Royal and ice': ['#203E75', '#BEECF7'],
  'Marine and copper': ['#123E49', '#DDA273'],
  'Espresso and cream': ['#3A281F', '#F4DFC1'],
  'Slate and citron': ['#34404F', '#E5EA81'],
  'Indigo and apricot': ['#2A2854', '#F5B583'],
  'Racing green and gold': ['#113D35', '#E6BA55'],
  'Black and jade': ['#18201F', '#73D3AB'],
  'Oxide and sand': ['#613628', '#EDCD93'],
  'Petrol and rose': ['#183E48', '#F0B6BE'],
  'Oxblood and parchment': ['#501E2B', '#EADDB8'],
  'Midnight and aqua': ['#1B2944', '#78DCCC'],
  'Walnut and sky': ['#41302C', '#A8CEEB'],
  'Spruce and mint': ['#233C38', '#B3E5CE'],
  'Plum and pearl': ['#482F48', '#ECE4F2'],
  'Cobalt and amber': ['#243563', '#F3BB58'],
  'Charcoal and vermilion': ['#26282D', '#FF7C5C'],
  'Storm and peach': ['#2A3751', '#F3B39C'],
  'Olive and linen': ['#3C412C', '#EBE5C6'],
  'Carbon and violet': ['#272436', '#C8A7F0'],
  'Bone and charcoal': ['#F3ECDD', '#30353C'],
  'Pearl and maroon': ['#EEE8ED', '#702C46'],
  'Ice and navy': ['#D4EBF1', '#213659'],
  'Sand and bronze': ['#EAD5AD', '#74482D'],
  'Mist and fir': ['#D8E6E1', '#255645'],
  'Silver and indigo': ['#D6DCE6', '#3F427A'],
  'Champagne and wine': ['#EEDFC2', '#71364A'],
  'Sea glass and teal': ['#BDDDCF', '#234F55'],
} as const;
type Colours = keyof typeof colours;

// Entries follow the fixed club slots in each league and campus slots in each conference.
const national = {
  FPL: [
    'Oxide and sand', 'Claret and silver', 'Olive and linen', 'Ice and navy',
    'Black and jade', 'Racing green and gold', 'Slate and citron', 'Sea glass and teal',
    'Indigo and apricot', 'Espresso and cream', 'Pine and ivory', 'Walnut and sky',
    'Petrol and rose', 'Spruce and mint', 'Navy and brass', 'Plum and pearl',
  ],
  GBL: [
    'Sand and bronze', 'Petrol and rose', 'Oxblood and parchment', 'Aubergine and lilac',
    'Sea glass and teal', 'Charcoal and vermilion', 'Pearl and maroon', 'Cobalt and amber',
    'Black and jade', 'Slate and citron', 'Graphite and coral', 'Carbon and violet',
    'Marine and copper', 'Plum and pearl', 'Champagne and wine', 'Bone and charcoal',
    'Indigo and apricot', 'Spruce and mint',
  ],
  IPL: [
    'Claret and silver', 'Espresso and cream', 'Plum and pearl', 'Pine and ivory',
    'Black and jade', 'Graphite and coral', 'Carbon and violet', 'Spruce and mint',
    'Royal and ice', 'Cobalt and amber', 'Navy and brass', 'Bone and charcoal',
    'Slate and citron', 'Racing green and gold', 'Mist and fir', 'Walnut and sky',
  ],
  TSL: [
    'Claret and silver', 'Royal and ice', 'Graphite and coral', 'Silver and indigo',
    'Mist and fir', 'Espresso and cream', 'Olive and linen', 'Sea glass and teal',
    'Oxide and sand', 'Aubergine and lilac', 'Racing green and gold', 'Oxblood and parchment',
    'Midnight and aqua', 'Walnut and sky', 'Navy and brass', 'Pearl and maroon',
  ],
  LPL: [
    'Champagne and wine', 'Carbon and violet', 'Petrol and rose', 'Marine and copper',
    'Indigo and apricot', 'Silver and indigo', 'Oxblood and parchment', 'Cobalt and amber',
    'Sand and bronze', 'Midnight and aqua',
  ],
  HBL: [
    'Oxide and sand', 'Marine and copper', 'Champagne and wine', 'Midnight and aqua',
    'Sand and bronze', 'Olive and linen', 'Mist and fir', 'Bone and charcoal',
    'Storm and peach', 'Charcoal and vermilion', 'Pine and ivory', 'Royal and ice',
    'Pearl and maroon', 'Silver and indigo',
  ],
  BPL: [
    'Ice and navy', 'Charcoal and vermilion', 'Aubergine and lilac', 'Storm and peach',
    'Royal and ice', 'Slate and citron', 'Carbon and violet', 'Indigo and apricot',
    'Claret and silver', 'Sand and bronze', 'Black and jade', 'Oxblood and parchment',
    'Sea glass and teal', 'Navy and brass', 'Racing green and gold', 'Mist and fir',
    'Pearl and maroon', 'Pine and ivory',
  ],
  APL: [
    'Storm and peach', 'Sand and bronze', 'Ice and navy', 'Claret and silver',
    'Indigo and apricot', 'Aubergine and lilac', 'Champagne and wine', 'Royal and ice',
    'Spruce and mint', 'Mist and fir', 'Cobalt and amber', 'Espresso and cream',
    'Walnut and sky', 'Plum and pearl', 'Midnight and aqua', 'Pearl and maroon',
    'Marine and copper', 'Graphite and coral',
  ],
  OPS: [
    'Storm and peach', 'Royal and ice', 'Olive and linen', 'Black and jade',
    'Ice and navy', 'Racing green and gold', 'Mist and fir', 'Cobalt and amber',
    'Charcoal and vermilion', 'Plum and pearl',
  ],
  KPL: [
    'Ice and navy', 'Oxblood and parchment', 'Racing green and gold', 'Storm and peach',
    'Pearl and maroon', 'Sea glass and teal', 'Champagne and wine', 'Sand and bronze',
    'Oxide and sand', 'Graphite and coral',
  ],
  CPL: [
    'Champagne and wine', 'Navy and brass', 'Claret and silver', 'Bone and charcoal',
    'Aubergine and lilac', 'Slate and citron', 'Sea glass and teal', 'Midnight and aqua',
    'Espresso and cream', 'Ice and navy', 'Graphite and coral', 'Silver and indigo',
    'Plum and pearl', 'Olive and linen', 'Cobalt and amber', 'Storm and peach',
    'Petrol and rose', 'Pine and ivory', 'Charcoal and vermilion', 'Oxide and sand',
  ],
  JPL: [
    'Carbon and violet', 'Slate and citron', 'Silver and indigo', 'Indigo and apricot',
    'Oxblood and parchment', 'Olive and linen', 'Midnight and aqua', 'Espresso and cream',
    'Walnut and sky', 'Black and jade', 'Spruce and mint', 'Navy and brass',
    'Pine and ivory', 'Marine and copper', 'Aubergine and lilac', 'Petrol and rose',
    'Bone and charcoal', 'Cobalt and amber', 'Charcoal and vermilion', 'Oxide and sand',
    'Mist and fir', 'Storm and peach', 'Ice and navy', 'Sand and bronze',
    'Plum and pearl', 'Champagne and wine',
  ],
} as const satisfies Record<NationalKey, readonly Colours[]>;

const college = {
  'Atlantic Coast': [
    'Bone and charcoal', 'Marine and copper', 'Silver and indigo', 'Carbon and violet',
    'Walnut and sky', 'Petrol and rose',
  ],
  'Mid-Atlantic': [
    'Mist and fir', 'Spruce and mint', 'Black and jade', 'Sea glass and teal',
    'Racing green and gold', 'Oxide and sand',
  ],
  'Carolina Piedmont': [
    'Charcoal and vermilion', 'Mist and fir', 'Cobalt and amber', 'Midnight and aqua',
    'Walnut and sky', 'Bone and charcoal',
  ],
  'Southern Tide': [
    'Silver and indigo', 'Olive and linen', 'Champagne and wine', 'Petrol and rose',
    'Aubergine and lilac', 'Storm and peach',
  ],
  'Gulf States': [
    'Graphite and coral', 'Oxide and sand', 'Plum and pearl', 'Bone and charcoal',
    'Navy and brass', 'Pearl and maroon',
  ],
  'Appalachian': [
    'Charcoal and vermilion', 'Claret and silver', 'Royal and ice', 'Black and jade',
    'Pearl and maroon', 'Pine and ivory',
  ],
  'Great Lakes': [
    'Espresso and cream', 'Sea glass and teal', 'Pearl and maroon', 'Royal and ice',
    'Graphite and coral', 'Silver and indigo',
  ],
  'Midwest': [
    'Storm and peach', 'Marine and copper', 'Olive and linen', 'Walnut and sky',
    'Carbon and violet', 'Oxide and sand',
  ],
  'Upper Lakes': [
    'Black and jade', 'Indigo and apricot', 'Champagne and wine', 'Silver and indigo',
    'Sea glass and teal', 'Charcoal and vermilion',
  ],
  'Prairie': [
    'Sand and bronze', 'Ice and navy', 'Espresso and cream', 'Cobalt and amber',
    'Carbon and violet', 'Plum and pearl',
  ],
  'Crossroads': [
    'Walnut and sky', 'Indigo and apricot', 'Royal and ice', 'Navy and brass',
    'Midnight and aqua', 'Ice and navy',
  ],
  'Lone Star': [
    'Racing green and gold', 'Carbon and violet', 'Midnight and aqua', 'Marine and copper',
    'Spruce and mint', 'Sand and bronze',
  ],
  'Mountain': [
    'Navy and brass', 'Indigo and apricot', 'Racing green and gold', 'Marine and copper',
    'Pine and ivory', 'Petrol and rose',
  ],
  'Southwest': [
    'Pine and ivory', 'Espresso and cream', 'Claret and silver', 'Bone and charcoal',
    'Black and jade', 'Oxblood and parchment',
  ],
  'Pacific South': [
    'Spruce and mint', 'Charcoal and vermilion', 'Aubergine and lilac', 'Oxblood and parchment',
    'Claret and silver', 'Graphite and coral',
  ],
  'Pacific North': [
    'Slate and citron', 'Aubergine and lilac', 'Oxblood and parchment', 'Petrol and rose',
    'Olive and linen', 'Claret and silver',
  ],
} as const satisfies Record<CollegeTeam['conference'], readonly Colours[]>;

export function nationalSupportingColours(league: NationalKey, slot: number) {
  return colours[national[league][slot]];
}

export function collegeSupportingColours(conference: CollegeTeam['conference'], slot: number) {
  return colours[college[conference][slot]];
}
