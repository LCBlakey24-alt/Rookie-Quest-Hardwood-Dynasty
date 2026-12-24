/**
 * New names for opening-roster players whose first name was that of a well-known real person, a joke, a name another
 * opening player also held, a repeated word, or one marked "J." because its league had run out of combinations. Keyed by player id;
 * ids, ratings and portraits do not depend on a name, so nothing else about the player changes.
 *
 * The screen was made by reading every opening name, from memory. It is not a complete check: common names will
 * always match someone. Careers that began before this list keep the names they started with (see `openingNames`
 * on CareerPortraits), so do not edit an entry: a career that has shown a name keeps it.
 */
export const openingNames: Readonly<Record<string, string>> = {
  // BSBL
  'leicester-4': 'Amir Shafiq', 'leicester-5': 'Charlie Ockley', 'leicester-6': 'Dev Solanki', 'leicester-7': 'Henry Thurlby',
  'cardiff-1': 'Rhys Maddocks',
  // NABL
  'nabl-phi-p10': 'Adrian Winslade', 'nabl-was-p2': 'Malik Hargrave', 'nabl-okc-p12': 'Adrian Lockridge', 'nabl-dal-p10': 'Damon Wexley',
  'nabl-mem-p3': 'Amari Brantwood',
  // IBL
  'ibl-blf-p7': 'Sergio Santolaria', 'ibl-blf-p11': 'Álvaro Barrutia', 'ibl-bde-p6': 'Álvaro Escalona', 'ibl-bde-p9': 'Emilio Miravete',
  'ibl-zzr-p5': 'Félix Lizarra', 'ibl-grc-p7': 'Nicolás Alcubierre', 'ibl-stc-p11': 'Javier Urdaneta', 'ibl-tfc-p6': 'Sergio Valdecasas',
  'ibl-bgb-p4': 'Nicolás Olabarri', 'ibl-grg-p1': 'Bruno Tordera', 'ibl-grg-p8': 'Javier Arrizala',
  // IB2
  'ib2-lgc-p3': 'Jorge Berrocal', 'ib2-out-p12': 'Diego Cifuentes', 'ib2-plv-p2': 'Rubén Montagut', 'ib2-pmp-p8': 'Mario Salvatierra',
  'ib2-tat-p1': 'Ángel Torrecilla',
  // ECL
  'ecl-lsn-p7': 'Goran Ravnkilde', 'ecl-lsn-p12': 'Luka Kolbeck', 'ecl-blp-p7': 'Oskar Estermann', 'ecl-atm-p7': 'Hannes Kestemont',
  'ecl-kac-p7': 'Dario Hallgrim',
  // FPL
  'fpl-02-p3': 'Simon Vaucelle', 'fpl-06-p9': 'Émile Castagnier', 'fpl-12-p5': 'Jules Beaurepaire', 'fpl-15-p7': 'Simon Lagarrigue',
  // GBL
  'gbl-01-p5': 'Emil Achterberg', 'gbl-02-p8': 'David Hollenbach', 'gbl-02-p12': 'Hannes Brinkhoff', 'gbl-03-p7': 'Paul Landwehr',
  'gbl-03-p12': 'David Steinkamp', 'gbl-04-p1': 'Emil Falkenrath', 'gbl-04-p4': 'Hannes Kronberger', 'gbl-05-p8': 'Hannes Morgenroth',
  'gbl-06-p2': 'Oskar Tiefenbach', 'gbl-07-p9': 'Anton Haselhorst', 'gbl-08-p10': 'Oskar Ellerbrock', 'gbl-08-p11': 'Paul Wendtland',
  'gbl-09-p1': 'Anton Oberländer', 'gbl-10-p5': 'Anton Gutzeit', 'gbl-11-p12': 'David Achterberg', 'gbl-12-p2': 'Felix Hollenbach',
  'gbl-12-p6': 'Kilian Brinkhoff', 'gbl-14-p5': 'Anton Landwehr', 'gbl-17-p4': 'David Falkenrath', 'gbl-18-p1': 'Nils Kronberger',
  'gbl-18-p3': 'Paul Morgenroth',
  // IPL
  'ipl-01-p3': 'Carlo Bragadin', 'ipl-05-p12': 'Paolo Castelnovo', 'ipl-08-p6': 'Marco Montefusco', 'ipl-09-p2': 'Bruno Tagliaferro',
  'ipl-10-p1': 'Riccardo Vallicelli', 'ipl-12-p4': 'Ivan Scarpellini', 'ipl-13-p3': 'Carlo Brandolini',
  // TSL
  'tsl-02-p7': 'Cem Akbulut', 'tsl-02-p12': 'Hakan Tuncel', 'tsl-03-p6': 'Sinan Yücesoy', 'tsl-15-p8': 'Yusuf Soydan',
  // LPL
  'lpl-01-p8': 'Jonas Vaitkūnas', 'lpl-01-p10': 'Lukas Skrebūnas',
  // HBL
  'hbl-01-p12': 'Nikos Kefalas', 'hbl-06-p4': 'Vasilis Zervas', 'hbl-06-p11': 'Giorgos Tsolakis', 'hbl-13-p1': 'Alexis Argyrou',
  'hbl-14-p4': 'Vasilis Moutsios', 'hbl-14-p8': 'Christos Vlachakis',
  // BPL
  'bpl-01-p4': 'Diego Bittencourt', 'bpl-01-p11': 'Lucas Quintela', 'bpl-02-p5': 'André Taveira', 'bpl-02-p8': 'Diego Drummond',
  'bpl-03-p2': 'João Siqueira', 'bpl-03-p3': 'Lucas Lacerda', 'bpl-04-p1': 'Eduardo Novaes', 'bpl-04-p7': 'Lucas Prates',
  'bpl-05-p7': 'Gabriel Assunção', 'bpl-06-p6': 'Breno Bragança', 'bpl-07-p3': 'Lucas Tourinho', 'bpl-07-p9': 'André Valadares',
  'bpl-10-p4': 'Tiago Pimentel', 'bpl-10-p5': 'André Sampaio', 'bpl-10-p9': 'Eduardo Figueiroa', 'bpl-12-p12': 'Tiago Albuquerque',
  'bpl-13-p7': 'Gabriel Cavalcante', 'bpl-15-p12': 'Diego Quintela', 'bpl-16-p4': 'Heitor Taveira', 'bpl-17-p5': 'Eduardo Drummond',
  'bpl-17-p6': 'Felipe Siqueira', 'bpl-18-p3': 'Rafael Lacerda', 'bpl-18-p4': 'Tiago Novaes', 'bpl-18-p9': 'Eduardo Prates',
  // APL
  'apl-01-p4': 'Cristian Arizmendi', 'apl-02-p2': 'Nicolás Bustamante', 'apl-02-p7': 'Bruno Echenique', 'apl-02-p9': 'Diego Iturralde',
  'apl-03-p2': 'Ignacio Lezcano', 'apl-03-p7': 'Pablo Aldecoa', 'apl-04-p10': 'Nicolás Sarmiento', 'apl-05-p2': 'Andrés Tagliabue',
  'apl-05-p9': 'Gonzalo Urquijo', 'apl-06-p6': 'Andrés Villafañe', 'apl-06-p9': 'Diego Carranza', 'apl-06-p10': 'Emiliano Dorrego',
  'apl-07-p6': 'Nicolás Galarza', 'apl-08-p1': 'Diego Huergo', 'apl-08-p4': 'Federico Irigoyen', 'apl-08-p5': 'Gonzalo Larralde',
  'apl-08-p11': 'Pablo Nogueira', 'apl-09-p5': 'Diego Oyarzábal', 'apl-09-p7': 'Facundo Pizzuti', 'apl-09-p12': 'Lucas Arizmendi',
  'apl-10-p2': 'Nicolás Echenique', 'apl-10-p9': 'Diego Lezcano', 'apl-10-p12': 'Federico Aldecoa', 'apl-11-p6': 'Nicolás Tagliabue',
  'apl-13-p11': 'Joaquín Urquijo', 'apl-14-p2': 'Nicolás Villafañe', 'apl-14-p3': 'Pablo Carranza', 'apl-14-p9': 'Diego Dorrego',
  'apl-15-p10': 'Andrés Galarza', 'apl-15-p12': 'Cristian Huergo', 'apl-16-p11': 'Pablo Irigoyen', 'apl-18-p3': 'Pablo Larralde',
  // OPS
  'ops-01-p7': 'George Thornbury', 'ops-01-p12': 'Liam Wakeling', 'ops-02-p7': 'Callum Ashdown', 'ops-04-p3': 'George Birtles',
  'ops-04-p6': 'Jack Colquhoun', 'ops-05-p7': 'George Easterbrook', 'ops-07-p1': 'Isaac Fairweather', 'ops-07-p2': 'Jack Illingworth',
  'ops-07-p4': 'Liam Kingsmill', 'ops-07-p9': 'Aaron Lethbridge', 'ops-08-p3': 'George Penrose', 'ops-08-p11': 'Oliver Quigley',
  'ops-09-p10': 'Jack Merrivale', 'ops-09-p12': 'Liam Thornbury',
  // KPL
  'kpl-02-p2': 'Pyo Seong-min', 'kpl-02-p10': 'Tak Tae-hyun', 'kpl-03-p7': 'Seok Ho-jin', 'kpl-04-p6': 'Nam Ji-hun', 'kpl-05-p2': 'Bang Min-jun',
  'kpl-05-p4': 'Gil Jun-ho', 'kpl-06-p11': 'Do Seung-ho', 'kpl-07-p2': 'Yeo Ji-hun', 'kpl-08-p3': 'Ok Seung-ho', 'kpl-08-p6': 'Ban Ji-hun',
  'kpl-09-p11': 'Pyo Si-woo',
  // CPL
  'cpl-04-p4': 'Shao Chen',
  'cpl-01-p2': 'Qiu Yichen', 'cpl-02-p5': 'Shen Zihao', 'cpl-02-p6': 'Tang Hanyu', 'cpl-03-p6': 'Zou Jiahao', 'cpl-03-p8': 'Peng Bowen',
  'cpl-03-p9': 'Fu Yuxuan', 'cpl-03-p10': 'Kong Zihan', 'cpl-04-p9': 'Meng Zixuan', 'cpl-05-p1': 'Qin Yifan', 'cpl-05-p5': 'Shao Yichen',
  'cpl-06-p2': 'Xie Zihao', 'cpl-06-p5': 'Zeng Hanyu', 'cpl-06-p6': 'Yin Jiahao', 'cpl-06-p11': 'Ren Bowen', 'cpl-06-p12': 'Qiu Jiahao',
  'cpl-07-p3': 'Shen Bowen', 'cpl-07-p9': 'Tang Yuxuan', 'cpl-09-p8': 'Zou Zihan', 'cpl-10-p2': 'Peng Zixuan', 'cpl-10-p4': 'Fu Yifan',
  'cpl-11-p5': 'Kong Yichen', 'cpl-11-p8': 'Meng Zihao', 'cpl-11-p9': 'Qin Hanyu', 'cpl-13-p1': 'Shao Jiahao', 'cpl-13-p4': 'Xie Bowen',
  'cpl-13-p5': 'Zeng Yuxuan', 'cpl-13-p7': 'Yin Zihan', 'cpl-14-p6': 'Ren Zixuan', 'cpl-16-p10': 'Qiu Zihan', 'cpl-17-p1': 'Shen Zixuan',
  'cpl-19-p9': 'Tang Yifan', 'cpl-19-p10': 'Zou Yichen',
  // JPL
  'jpl-01-p9': 'Tachikawa Makoto', 'jpl-01-p10': 'Minagawa Naoki', 'jpl-02-p2': 'Shirasaki Takumi', 'jpl-04-p5': 'Onodera Makoto',
  'jpl-05-p1': 'Kuramoto Akira', 'jpl-05-p7': 'Hayasaka Kaito', 'jpl-06-p4': 'Isobe Yuki', 'jpl-08-p5': 'Munakata Makoto',
  'jpl-08-p12': 'Nishimori Yuki', 'jpl-09-p1': 'Okazawa Akira', 'jpl-10-p4': 'Tsukada Yuki', 'jpl-11-p1': 'Wakisaka Makoto',
  'jpl-11-p4': 'Yonekura Riku', 'jpl-11-p8': 'Katsuragi Yuki', 'jpl-11-p10': 'Morishige Daichi', 'jpl-12-p5': 'Kitahara Makoto',
  'jpl-13-p5': 'Segawa Hiroki', 'jpl-14-p5': 'Hirasawa Akira', 'jpl-15-p2': 'Aoshima Naoki', 'jpl-16-p5': 'Higashino Makoto',
  'jpl-16-p6': 'Tachikawa Naoki', 'jpl-17-p5': 'Minagawa Hiroki', 'jpl-18-p5': 'Shirasaki Akira', 'jpl-18-p9': 'Onodera Hiroki',
  'jpl-19-p2': 'Kuramoto Naoki', 'jpl-19-p9': 'Hayasaka Akira', 'jpl-20-p1': 'Isobe Hiroki', 'jpl-20-p4': 'Munakata Kenta', 'jpl-22-p4': 'Okazawa Yuki',
  'jpl-25-p2': 'Tsukada Daichi', 'jpl-26-p5': 'Wakisaka Akira', 'jpl-26-p6': 'Yonekura Daichi', 'jpl-26-p7': 'Katsuragi Haruto',
  'jpl-26-p8': 'Morishige Hayato', 'jpl-26-p9': 'Kitahara Hiroki', 'jpl-26-p10': 'Segawa Itsuki', 'jpl-26-p11': 'Hirasawa Kaito',
  'jpl-26-p12': 'Aoshima Kenta',
};
