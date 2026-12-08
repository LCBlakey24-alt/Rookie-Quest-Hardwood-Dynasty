import { nationalSupportingColours } from './clubSupportingColours';
import { nationalFormats, nationalKeys, type NationalKey } from './nationalFormats';
import { clubCrestImage } from '../game/clubCrests';
import { seededDrawKey } from '../game/competitionRules';
import { seedShootingRatings } from '../game/playerSkills';
import type { Player, Team } from '../types/basketball';

const cities: Record<NationalKey, string> = {
 FPL: 'Paris|Lyon|Monaco|Strasbourg|Le Mans|Dijon|Limoges|Nancy|Cholet|Bourg-en-Bresse|Gravelines|Nanterre|Saint-Quentin|Chalon-sur-Saône|Évreux|Boulazac',
 GBL: 'Berlin|Munich|Ulm|Bonn|Oldenburg|Bamberg|Würzburg|Hamburg|Braunschweig|Chemnitz|Heidelberg|Ludwigsburg|Vechta|Rostock|Frankfurt|Jena|Weißenfels|Trier',
 IPL: 'Bologna|Milan|Brescia|Venice|Trento|Trieste|Reggio Emilia|Tortona|Treviso|Cremona|Varese|Sassari|Naples|Trapani|Cantù|Pesaro',
 TSL: 'Istanbul|Istanbul|Istanbul|Ankara|Bursa|Bursa|Izmir|Izmir|Manisa|Denizli|Mersin|Trabzon|Gaziantep|Balıkesir|Antalya|Eskişehir',
 LPL: 'Vilnius|Kaunas|Klaipėda|Šiauliai|Panevėžys|Jonava|Utena|Kėdainiai|Alytus|Gargždai',
 HBL: 'Athens|Piraeus|Thessaloniki|Patras|Peristeri|Marousi|Rhodes|Karditsa|Lavrio|Mykonos|Ioannina|Heraklion|Volos|Larissa',
 BPL: 'São Paulo|Rio de Janeiro|Bauru|Franca|Brasília|Belo Horizonte|Curitiba|Mogi das Cruzes|São José dos Campos|Pato Branco|Caxias do Sul|Fortaleza|Recife|Salvador|Vitória|Campinas|Porto Alegre|Sorocaba',
 APL: 'Buenos Aires|Buenos Aires|Córdoba|Córdoba|Comodoro Rivadavia|Corrientes|Corrientes|Junín|Chivilcoy|Mar del Plata|Santiago del Estero|La Banda|Oberá|Olavarría|Lanús|Formosa|Río Cuarto|San Luis',
 OPS: 'Sydney|Melbourne|Melbourne|Perth|Adelaide|Brisbane|Cairns|Wollongong|Hobart|Auckland',
 KPL: 'Seoul|Seoul|Suwon|Busan|Changwon|Daegu|Wonju|Goyang|Ulsan|Anyang',
 CPL: 'Beijing|Beijing|Shanghai|Guangzhou|Dongguan|Shenzhen|Hangzhou|Ningbo|Nanjing|Suzhou|Jinan|Qingdao|Shenyang|Changchun|Tianjin|Taiyuan|Chengdu|Ürümqi|Quanzhou|Jinhua',
 JPL: 'Sapporo|Sendai|Akita|Utsunomiya|Maebashi|Ota|Koshigaya|Funabashi|Kashiwa|Tokyo|Tachikawa|Yokohama|Kawasaki|Niigata|Toyama|Kanazawa|Nagoya|Kariya|Toyohashi|Kyoto|Osaka|Kobe|Shiga|Hiroshima|Saga|Naha',
};
const clubNames = ['Signal','Forge','Breakwater','Meridian','Crest','Orbit','Watch','Bridge','Mosaic','Palisade','Freight','Forgefront','Pharos','Summit','Foundry','Aviators','Cyclones','Arc','Ripple','Garrison','Helix','Granite','Harbour','Kiln','Gliders','Wayfarers'];
const colours = ['#418EC2','#B65776','#D17B43','#6660C9','#339775','#B88B3E','#469994','#9966AD','#C55C4A','#677BA9','#BD6B8D','#7A8F56'];
const positions = ['PG','SG','SF','PF','C'] as const;
const archetypes: Player['archetype'][] = ['Floor General','Sharpshooter','Two-Way Wing','Stretch Big','Rim Protector','Sixth Man','Slasher','Lockdown Defender','Glass Cleaner','Playmaking Big','Veteran Leader','Raw Prospect'];
const styles = ['Balanced Team Basketball','Transition Scoring','Star-led Half Court','Three-Point Heavy','Defence and Rebounding'];
const given: Record<NationalKey,string> = {
 FPL: 'Adrien|Bastien|Cédric|Damien|Émile|Fabien|Hugo|Ismaël|Jules|Luc|Maxime|Noé|Pascal|Rémi|Simon|Théo',
 GBL: 'Anton|Benedikt|Clemens|David|Emil|Felix|Gregor|Hannes|Jannik|Kilian|Leon|Manuel|Nils|Oskar|Paul|Tobias',
 IPL: 'Alessio|Bruno|Carlo|Dario|Elia|Fabio|Gabriele|Ivan|Luca|Marco|Nico|Paolo|Riccardo|Sandro|Toni|Valerio',
 TSL: 'Ali|Bora|Cem|Deniz|Efe|Fırat|Gökhan|Hakan|İlker|Kerem|Levent|Mert|Ozan|Sinan|Taylan|Yusuf',
 LPL: 'Aidas|Arnas|Domantas|Domas|Edgaras|Gytis|Ignas|Jonas|Karolis|Lukas|Mantas|Nojus|Paulius|Rokas|Tadas|Tomas',
 HBL: 'Alexis|Andreas|Angelos|Christos|Dimitris|Elias|Giorgos|Ioannis|Kostas|Leonidas|Manolis|Nikos|Panos|Petros|Spiros|Vasilis',
 BPL: 'André|Breno|Caio|Diego|Eduardo|Felipe|Gabriel|Heitor|Igor|João|Lucas|Murilo|Nicolas|Otávio|Rafael|Tiago',
 APL: 'Agustín|Andrés|Bruno|Cristian|Diego|Emiliano|Facundo|Federico|Gonzalo|Ignacio|Joaquín|Lucas|Marcos|Nicolás|Pablo|Ramiro',
 OPS: 'Aaron|Blake|Callum|Dylan|Eli|Felix|George|Hugo|Isaac|Jack|Kieran|Liam|Mason|Nate|Oliver|Ryan',
 KPL: 'Ji-ho|Min-jun|Seo-jun|Jun-ho|Do-yun|Tae-hyun|Seung-ho|Jae-min|Hyeon-woo|Ji-hun|Si-woo|Ye-jun|Hyun-jun|Seong-min|Ho-jin|Dong-hyun',
 CPL: 'Wei|Hao|Yichen|Zixuan|Ming|Yuxuan|Jun|Chen|Jiahao|Zihao|Yifan|Zihan|Bowen|Tao|Hanyu|Jian',
 JPL: 'Akira|Daichi|Haruto|Hayato|Hiroki|Itsuki|Kaito|Kenta|Makoto|Naoki|Ren|Riku|Sota|Takumi|Yuto|Yuki',
};
const surnames: Record<NationalKey,string> = {
 FPL: 'Aubert|Bailly|Charpentier|Dumont|Fabre|Girard|Henry|Joubert|Leroux|Martin|Noël|Olivier|Perret|Roux|Thomas|Vidal|Bouvier|Tessier|Collet',
 GBL: 'Adler|Bauer|Dietrich|Eckert|Fischer|Graf|Hahn|Jung|Keller|Lange|Meier|Neumann|Otto|Ritter|Schmidt|Voss|Weber|Wolf|Zimmer',
 IPL: 'Amato|Bellini|Conti|De Luca|Esposito|Ferri|Galli|Lombardi|Marino|Neri|Orlando|Pellegrini|Ricci|Rossi|Serra|Villa|Bassi|Grassi|Gallo',
 TSL: 'Acar|Aydın|Bayrak|Çelik|Demir|Eren|Güneş|Kaya|Keskin|Koç|Kurt|Özkan|Polat|Şahin|Taş|Uçar|Yalçın|Yıldız|Yılmaz',
 LPL: 'Adomaitis|Balčiūnas|Gedvilas|Grigas|Ivanauskas|Jankus|Jonaitis|Kazlauskas|Kairys|Lukas|Mikalauskas|Norvaiša|Petraitis|Rimkus|Sakalauskas|Šimkus|Stankevičius|Valaitis|Žukauskas',
 HBL: 'Alexiou|Dimas|Fotis|Georgiou|Iliadis|Ioannou|Karas|Karras|Lambros|Makris|Nikolaidis|Pappas|Petrou|Rallis|Sarris|Stavrou|Theocharis|Vrettos|Zografos',
 BPL: 'Alves|Barros|Campos|Costa|Dias|Ferraz|Gomes|Lima|Lopes|Machado|Mendes|Nunes|Pereira|Ramos|Reis|Rocha|Santos|Silva|Vieira',
 APL: 'Acosta|Aguirre|Alonso|Benítez|Cáceres|Domínguez|Escobar|Ferreyra|Gómez|Herrera|Ibarra|López|Martínez|Navarro|Ortega|Peralta|Rivero|Suárez|Vega',
 OPS: 'Abbott|Baxter|Campbell|Dawson|Evans|Flynn|Gordon|Harris|Irwin|Jamieson|Kelly|Lawson|Martin|Nolan|Owen|Parker|Reed|Sutton|Wilson',
 KPL: 'Ahn|Baek|Cha|Choi|Han|Hong|Hwang|Jang|Jeon|Jung|Kang|Kim|Kwon|Lee|Lim|Moon|Park|Shin|Yoon',
 CPL: 'Cai|Chen|Deng|Fang|Guo|Han|Huang|Jiang|Li|Lin|Liu|Lu|Ma|Sun|Wang|Xu|Yang|Zhang|Zhou',
 JPL: 'Abe|Endo|Fujita|Hasegawa|Hayashi|Inoue|Ito|Kato|Kobayashi|Matsuda|Mori|Nakamura|Ogawa|Saito|Sato|Suzuki|Takahashi|Tanaka|Watanabe',
};

export function nationalDivision(teamId: string) {
  if (!teamId.startsWith('jpl-')) return null;
  return Number(teamId.slice(4)) <= 13 ? 'East' : 'West';
}

function createTeams(key: NationalKey): Team[] {
  const names = given[key].split('|'), families = surnames[key].split('|');
  const tag = key.toLowerCase();
  return cities[key].split('|').map((city, i) => {
    const id = `${tag}-${String(i+1).padStart(2,'0')}`;
    const name = `${city} ${clubNames[i]}`;
    const shortName = `${city.normalize('NFKD').replace(/[^A-Za-z]/g,'').slice(0,2).toUpperCase()}${(i+1).toString(36).toUpperCase()}`;
    const draw = (field: string) => seededDrawKey(id, field);
    const reputation = 63 + draw('rep') % 25;
    const primaryColor = colours[(i + tag.charCodeAt(0)) % colours.length];
    const [secondaryColor, tertiaryColor] = nationalSupportingColours(key, i);
    const style = styles[draw('style') % styles.length];
    const nation = key === 'OPS' ? city === 'Auckland' ? 'New Zealand' : 'Australia' : key === 'FPL' && city === 'Monaco' ? 'Monaco' : nationalFormats[key].region;
    return {
      id, city, name, shortName, nation, primaryColor, secondaryColor, tertiaryColor, reputation,
      identity: nationalDivision(id) ? `${nationalDivision(id)} Division` : style, playStyle: style,
      foundedYear: 1959 + draw('founded') % 52, championships: reputation > 81 ? draw('titles') % 5 : 0,
      historicPlayers: [], legacyStory: `${city} franchise in the ${nationalFormats[key].title}.`,
      record: { wins: 0, losses: 0 }, logoUrl: clubCrestImage({ id, name, shortName, primaryColor, secondaryColor }),
      roster: Array.from({length:12}, (_, j) => {
        const slot = 12*i + j;
        const pid = `${id}-p${j+1}`, sample = (f:string) => seededDrawKey(pid,f);
        const age = j===11 ? 18+sample('age')%5 : j===10 ? 31+sample('age')%6 : 21+sample('age')%11;
        const overall = (j<5 ? 73 : j<10 ? 67 : 62) + Math.floor((reputation-64)/4) + sample('rating')%7;
        const first = names[slot % names.length], last = families[slot % families.length];
        const localName = ['CPL','KPL','JPL'].includes(key) ? `${last} ${first}` : `${first} ${last}`;
        // The two name pools have 304 combinations, so a 26-club league adds initials for the final eight seats.
        return seedShootingRatings({id:pid,name:slot >= names.length*families.length ? `${localName} J.` : localName,
          age, position: positions[j%5], role:j<5?'Starter':j<10?'Rotation':j===10?'Depth':'Prospect',
          archetype:archetypes[j], overall, potential:overall+(age<24 ? 5+sample('potential')%10 : age<31 ? sample('potential')%5 : 0),
          morale:66+sample('morale')%19,form:64+sample('form')%17 });
      }),
    };
  });
}

export const nationalClubLists = Object.fromEntries(nationalKeys.map(key => [key, createTeams(key)])) as Record<NationalKey, Team[]>;
