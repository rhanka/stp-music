// Writes works.json and WORKS.md from the rows below. Usage: node catalogue/make.mjs
import { writeFileSync } from 'node:fs';
const S = { w: 'Weckerlin, Chansons et rondes enfantines, Garnier, 1870' };
// id | title | author | death (0: traditional) | known by | styles | fits | source
const rows = `
furet|Il court, il court, le furet|traditional, France|0|children's round|gentle, punk|kart: mountain pass|${S.w}, p. 86
clair-de-la-lune|Au clair de la lune|traditional, France|0|first tune of every beginner|gentle, punk|car: night city|${S.w}, p. 32
frere-jacques|Frère Jacques|traditional, France|0|canon|gentle, punk|kart: Paris|${S.w}, p. 85
dagobert|Le bon roi Dagobert|traditional, France|0|children's song|gentle, punk|kart: Paris cartoon|${S.w}, p. 47
cadet-rousselle|Cadet Rousselle|traditional, France|0|children's song|gentle, punk|kart: Paris 1900|${S.w}, p. 72
promenons-nous|Prom'nons-nous dans les bois|traditional, France|0|the wolf game|gentle, punk|kart: jungle|${S.w}, p. 60
pont-avignon|Sur le pont d'Avignon|traditional, France|0|the dance on the bridge|gentle, punk|kart: beach|${S.w}, p. 20
jingle-bells|Jingle Bells|James Lord Pierpont|1893|Christmas|punk, bells|snow, December|
drunken-sailor|Drunken Sailor|traditional, sea shanty|0|sailors' chorus|folk punk, accordion|boats|
greensleeves|Greensleeves|traditional, England|0|Renaissance ballad|guitar, celtic rock|castles, puzzles|
korobeiniki|Korobeiniki|traditional, Russia|0|fast Russian dance|ska, 8-bit|none before advice: tied in the public mind to a puzzle game of others|
cancan|Orpheus in the Underworld: galop|Jacques Offenbach|1880|French cancan|punk, ska|kart: Paris 1900|
william-tell|William Tell: finale of the overture|Gioachino Rossini|1868|galloping horses|punk, surf|kart|
beethoven-5|Symphony no. 5: first movement|Ludwig van Beethoven|1827|pom pom pom pom|metal|car: night city|
ode-to-joy|Symphony no. 9: Ode to Joy|Ludwig van Beethoven|1827|the European anthem|punk, brass|podium|
fur-elise|Für Elise|Ludwig van Beethoven|1827|first notes on the piano|8-bit, reggae|platform games|
turkish-march|Piano sonata no. 11: Turkish March|Wolfgang Amadeus Mozart|1791|hopping piano|ska, 8-bit|platform games, pinball|
night-music|Eine kleine Nachtmusik|Wolfgang Amadeus Mozart|1791|the opening call|swing, 8-bit|board games|
summer-storm|The Four Seasons: Summer, third movement|Antonio Vivaldi|1741|furious violins|metal|car|
spring|The Four Seasons: Spring|Antonio Vivaldi|1741|birds and sun|acoustic, bossa|gardens|
mountain-king|Peer Gynt: In the Hall of the Mountain King|Edvard Grieg|1907|faster and faster|metal, electro|last lap, chase|
morning|Peer Gynt: Morning Mood|Edvard Grieg|1907|sunrise|soft guitar|puzzles|
valkyries|Ride of the Valkyries|Richard Wagner|1883|the charge|metal, brass|last lap|
toccata|Toccata and Fugue in D minor, BWV 565|attributed to Johann Sebastian Bach|1750|horror film organ|organ rock|pinball|
bald-mountain|Night on Bald Mountain|Modest Mussorgsky (arranged by Rimsky-Korsakov)|1908|witches' night|metal|pinball, night|
great-gate|Pictures at an Exhibition: The Great Gate of Kiev|Modest Mussorgsky|1881|solemn bells; piano score only, an orchestral version by others has its own rights|brass rock|victory|
bumblebee|Flight of the Bumblebee|Nikolai Rimsky-Korsakov|1908|the insect|shred guitar|speed, hurry-up|
sugar-plum|The Nutcracker: Dance of the Sugar Plum Fairy|Pyotr Tchaikovsky|1893|celesta|music box, trap|puzzles, December|
swan-lake|Swan Lake: scene|Pyotr Tchaikovsky|1893|the oboe of the swans|metal ballad|night|
1812|1812 Overture: finale|Pyotr Tchaikovsky|1893|the cannons|punk, brass|victory|
radetzky|Radetzky March|Johann Strauss I|1849|clapping hands|ska punk|start grid|
blue-danube|The Blue Danube|Johann Strauss II|1899|the waltz|reggae, waltz|boats|
hungarian-5|Hungarian Dance no. 5|Johannes Brahms|1897|slow then fast|gypsy punk|kart|
hungarian-rhapsody|Hungarian Rhapsody no. 2|Franz Liszt|1886|cartoon chases|swing, punk|kart: cartoon|
toreador|Carmen: Toreador Song|Georges Bizet|1875|the bullring|ska, brass|start grid|
habanera|Carmen: Habanera|Georges Bizet|1875|the slow dance|dub, tango|garage, menus|
maple-leaf|Maple Leaf Rag|Scott Joplin|1917|ragtime piano|ragtime, punk|1900, card games|
entertainer|The Entertainer|Scott Joplin|1917|ragtime piano|ragtime, ukulele|1900, card games|
danse-macabre|Danse macabre|Camille Saint-Saëns|1921|skeletons' waltz|gothic rock|pinball, night|
gymnopedie-1|Gymnopédie no. 1|Erik Satie|1925|calm piano|ambient|puzzles|
debussy-clair|Suite bergamasque: Clair de lune|Claude Debussy|1918|moonlight piano|ambient|puzzles, night|
canon-d|Canon in D|Johann Pachelbel|1706|wedding canon|guitar rock|credits|
`.trim().split('\n').map(l => l.split('|'));
const works = rows.map(([id, title, author, death, knownBy, styles, fits, source]) => {
  death = +death;
  return { id, title, author, authorDied: death || null, knownBy, styles: styles.split(', '), fits,
    source: source || null, rights: source ? 'public domain, source read' : 'expected public domain, source to read' };
});
for (const w of works) if (w.authorDied && w.authorDied > 1950) throw Error(w.id);
if (new Set(works.map(w => w.id)).size !== works.length) throw Error('duplicate id');
const refused = [
  ['Carmina Burana (O Fortuna)', 'Carl Orff died in 1982'], ['Sabre Dance', 'Aram Khachaturian died in 1978'],
  ['Peter and the Wolf', 'Sergei Prokofiev died in 1953: not free in every country'],
  ['Meunier, tu dors', 'twentieth century song'], ['Il était un petit navire', 'no score of the known tune found before 1900'],
  ['Boléro', 'Maurice Ravel died in 1937, but the work has been the subject of disputes'], ['Film, game and pop music', 'protected, even when we play it ourselves'],
];
const here = new URL('.', import.meta.url);
writeFileSync(new URL('works.json', here), JSON.stringify({ works, refused: refused.map(([title, why]) => ({ title, why })) }, null, 2) + '\n');
writeFileSync(new URL('WORKS.md', here), `# Works we may play in our own way

${works.length} well-known works. The composition is free; a recording or a modern arrangement of it is not. We write our own arrangement from a source that we have read.

Before a piece is made: find a score published before 1900 (or before 1930 for the latest authors here), read it, write its reference in \`source\`. ${works.filter(w => w.source).length} are done. Dates of death come from general knowledge and are to be confirmed at the same time.

| Work | Author | Known by | Styles to try | Fits | Rights |
|---|---|---|---|---|---|
${works.map(w => `| ${w.title} | ${w.author}${w.authorDied ? ` (d. ${w.authorDied})` : ''} | ${w.knownBy} | ${w.styles.join(', ')} | ${w.fits} | ${w.source ? `free: ${w.source}` : 'source to read'} |`).join('\n')}

## Not used

${refused.map(([t, y]) => `- ${t}: ${y}.`).join('\n')}

Edit \`make.mjs\`, then run \`node catalogue/make.mjs\`.
`);
console.log(works.length, 'works');
