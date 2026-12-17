// Append new clubs without rerolling people already in a career.
import fs from 'node:fs';
import { createServer } from 'vite';
const file = 'src/data/openingStaff.json';
const cast = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
const names = new Set(Object.values(cast).flat().map(person => person.name));
const male = 'Aaron Albert Andres Anthony Arturo Ben Bryce Carlos Daniel David Darius Eric Felix Francis Hiro Hugo Ian Ivan Joel Jonathan Karim Kenneth Leon Liam Louis Marco Mateo Maxwell Michael Niko Oliver Omar Oscar Patrick Philip Rafael Ravi Robert Sam Simon Tariq Tomas Victor William Yuki Zach'.split(' ');
const female = 'Amara Ana Andrea Audrey Carmen Clara Diana Elise Emily Eva Grace Hana Helen Ingrid Irene Jade Jana Jennie Jess Julia Kate Lena Lucia Maria Marie Maya Nadia Natalie Nina Noa Priya Rosa Sarah Sofia Sonya Tara Yara Zoe'.split(' ');
const family = 'Alexander Ali Alves Andersen Arora Baker Bell Bianchi Blake Brooks Brown Chen Choi Cole Cooper Costa Cruz Das Davies Diaz Dixon Edwards Ellis Fischer Flores Ford Fox Garcia Grant Green Hayes Hill Howard Huang Hughes Jackson Jones Khan Kim King Klein Kumar Lee Lewis Lin Lopez Martins Miles Moore Moreau Murphy Nelson Nguyen Nolan Okafor Ortiz Park Patel Peters Pinto Quinn Ramos Reid Roberts Rivera Rossi Ryan Scott Shah Silva Singh Smith Tanaka Taylor Thompson Turner Walker Walsh Wang Wilson Wright Young'.split(' ');
const server = await createServer({ configFile: false, appType: 'custom', server: { middlewareMode: true, ws: false }, optimizeDeps: { noDiscovery: true } });
try {
  const { allStockClubs } = await server.ssrLoadModule('/src/data/competitions.ts');
  const { careerRng } = await server.ssrLoadModule('/src/game/careerPipeline.ts');
  const { staffCandidates, candidatesForDepartment } = await server.ssrLoadModule('/src/game/staffDepartment.ts');
  for (const person of [...staffCandidates, ...candidatesForDepartment()]) names.add(person.name);
  for (const { id } of allStockClubs) {
    if (id === 'bristol-breakers' || cast[id]) continue;
    const draw = careerRng('backroom-v1/' + id);
    const pick = list => list[Math.floor(draw() * list.length)];
    const faces = Array.from({ length: 16 }, (_, i) => i);
    cast[id] = Array.from({ length: 4 }, () => {
      const [portrait] = faces.splice(Math.floor(draw() * faces.length), 1);
      const given = [0, 2, 5, 7].includes(portrait) ? female : male;
      let name;
      for (let tries = 0; tries < 500; tries++) {
        name = pick(given) + ' ' + pick(family);
        if (!names.has(name)) break;
      }
      if (names.has(name)) throw Error('Expand the opening staff name pools');
      names.add(name);
      return { name, portrait };
    });
  }
  fs.writeFileSync(file, '{\n' + Object.entries(cast).map(([id, staff]) => '  ' + JSON.stringify(id) + ': ' + JSON.stringify(staff)).join(',\n') + '\n}\n');
} finally {
  await server.close();
}
