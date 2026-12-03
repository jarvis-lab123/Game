// Generates data/generated.ts from open data packages (devDependencies, not shipped):
// world-countries, i18n-iso-countries, all-the-cities (GeoNames), pokemon, CLDR (language + currency names, EN/DE).
// Rarity here is MECHANICAL and documented in docs/research/scoring_system.md:
//   countries/capitals -> rank by population (sum of GeoNames cities), cities -> population rank,
//   languages -> hand-listed world languages, then official-in-some-country, then the rest; Pokémon -> by generation.
// Run: node scripts/gen-data.mjs
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const wc = require('world-countries');
const ic = require('i18n-iso-countries'); ic.registerLocale(require('i18n-iso-countries/langs/de.json')); ic.registerLocale(require('i18n-iso-countries/langs/en.json'));
const cities = require('all-the-cities');
const pokemon = require('pokemon');
const langEn = require('cldr-localenames-full/main/en/languages.json').main.en.localeDisplayNames.languages;
const langDe = require('cldr-localenames-full/main/de/languages.json').main.de.localeDisplayNames.languages;
const curEn = require('cldr-numbers-full/main/en/currencies.json').main.en.numbers.currencies;
const curDe = require('cldr-numbers-full/main/de/currencies.json').main.de.numbers.currencies;

const T = ['plankton', 'clever', 'schooler', 'rare', 'deepcut', 'krillion']; // group order
const bad = /[,|=()?]/;
const clean = s => String(s ?? '').replace(/\s+/g, ' ').trim();
const ok = s => s && s.length >= 2 && s.length <= 60 && !bad.test(s);
/** Build the "g1 | g2 | ..." answer string from [{names:[canonical,...aliases], tier:0..5}] (tier index into T). */
function spec(items) {
  const groups = Array.from({ length: 6 }, () => []); const seen = new Set();
  for (const it of items) {
    const names = [...new Set(it.names.map(clean).filter(ok))]; if (!names.length) continue;
    const key = names[0].toLowerCase(); if (seen.has(key)) continue; seen.add(key);
    groups[it.tier].push(names.join('='));
  }
  return groups.map(g => g.join(', ')).join(' | ');
}
const out = [];
const add = (id, category, en, de, items, min = 3) => { const answers = spec(items); const n = answers.split(/[|,]/).filter(s => s.trim()).length; if (n >= min) out.push({ id, category, en, de, answers }); };

// ---------- countries ----------
const pop = {}; for (const c of cities) pop[c.country] = (pop[c.country] ?? 0) + c.population;
const countries = wc.filter(c => c.cca2 && ic.getName(c.cca2, 'en')).map(c => ({
  code: c.cca2, cca3: c.cca3, en: c.name.common, de: ic.getName(c.cca2, 'de') ?? c.translations.deu?.common ?? c.name.common,
  official: c.name.official, deOfficial: c.translations.deu?.official, alts: c.altSpellings.filter(a => a.length >= 4), capital: c.capital ?? [],
  region: c.region, subregion: c.subregion, area: c.area, borders: c.borders, landlocked: c.landlocked, languages: c.languages ?? {}, currencies: c.currencies ?? {}, independent: c.independent,
  pop: pop[c.cca2] ?? 0,
})).sort((a, b) => (b.pop - a.pop) || (b.area - a.area));
countries.forEach((c, i) => { c.rank = i + 1; });
const cTier = c => c.rank <= 22 ? 0 : c.rank <= 60 ? 2 : c.rank <= 130 ? 3 : c.rank <= 215 ? 4 : 5;
const byCode = Object.fromEntries(countries.map(c => [c.code, c])); const byCca3 = Object.fromEntries(countries.map(c => [c.cca3, c]));
const cNames = c => [c.en, c.de, ...(c.official !== c.en ? [c.official] : []), ...(c.deOfficial && c.deOfficial !== c.de ? [c.deOfficial] : []), ...c.alts];
const cItem = c => ({ names: cNames(c), tier: cTier(c) });

// letters
const letters = {}; for (const c of countries) (letters[c.en[0].toUpperCase()] ??= []).push(c);
for (const [L, list] of Object.entries(letters)) if (list.length >= 5)
  add(`gen-cl-${L}`, 'geography', `Name a country whose English name starts with “${L}”`, `Nenne ein Land, dessen englischer Name mit „${L}“ beginnt`, list.map(cItem));
// sub-regions
const SUB = { 'Western Africa': ['Westafrika'], 'Eastern Africa': ['Ostafrika'], 'Northern Africa': ['Nordafrika'], 'Southern Africa': ['das südliche Afrika'], 'Middle Africa': ['Zentralafrika'], 'Caribbean': ['der Karibik'], 'Central America': ['Mittelamerika'], 'South America': ['Südamerika'], 'South-Eastern Asia': ['Südostasien'], 'Eastern Asia': ['Ostasien'], 'Southern Asia': ['Südasien'], 'Central Asia': ['Zentralasien'], 'Western Asia': ['Vorderasien'], 'Northern Europe': ['Nordeuropa'], 'Western Europe': ['Westeuropa'], 'Eastern Europe': ['Osteuropa'], 'Southern Europe': ['Südeuropa'], 'Polynesia': ['Polynesien'], 'Melanesia': ['Melanesien'], 'Micronesia': ['Mikronesien'], 'Northern America': ['Nordamerika'] };
const subs = {}; for (const c of countries) if (c.subregion) (subs[c.subregion] ??= []).push(c);
for (const [s, list] of Object.entries(subs)) if (SUB[s] && list.length >= 5)
  add(`gen-sub-${s.replace(/\W+/g, '-').toLowerCase()}`, 'geography', `Name a country or territory in ${s}`, `Nenne ein Land oder Gebiet in ${SUB[s][0]}`, list.map(cItem));
add('gen-landlocked', 'geography', 'Name a landlocked country', 'Nenne einen Binnenstaat (Land ohne Meerzugang)', countries.filter(c => c.landlocked).map(cItem));
add('gen-un-member', 'geography', 'Name a UN member state', 'Nenne ein Mitgliedsland der Vereinten Nationen', countries.filter(c => c.independent).map(cItem));
add('gen-country-world', 'geography', 'Name any country or territory in the world', 'Nenne irgendein Land oder Gebiet der Welt', countries.map(cItem));
// neighbours
const nbQ = countries.filter(c => c.borders.length >= 3 && c.rank <= 120 && c.independent).slice(0, 55);
for (const c of nbQ) {
  const list = c.borders.map(b => byCca3[b]).filter(Boolean); if (list.length < 3) continue;
  add(`gen-nb-${c.code.toLowerCase()}`, 'geography', `Name a country that borders ${c.en}`, `Nenne ein Land, das an ${c.de} grenzt`, list.map(cItem), 3);
}
// ---------- capitals ----------
const CAP_DE = { Vienna: 'Wien', Rome: 'Rom', Prague: 'Prag', Warsaw: 'Warschau', Athens: 'Athen', Lisbon: 'Lissabon', Brussels: 'Brüssel', Copenhagen: 'Kopenhagen', Moscow: 'Moskau', Kyiv: 'Kiew', Belgrade: 'Belgrad', Bucharest: 'Bukarest', Cairo: 'Kairo', Tokyo: 'Tokio', Beijing: 'Peking', 'New Delhi': 'Neu-Delhi', Tehran: 'Teheran', Baghdad: 'Bagdad', Damascus: 'Damaskus', Riyadh: 'Riad', 'Mexico City': 'Mexiko-Stadt', Havana: 'Havanna', Brasília: 'Brasilia', Algiers: 'Algier', Khartoum: 'Khartum', Mogadishu: 'Mogadischu', 'Addis Ababa': 'Addis Abeba', Luxembourg: 'Luxemburg', Nicosia: 'Nikosia', Reykjavík: 'Reykjavik', Yerevan: 'Eriwan', Tashkent: 'Taschkent', Ashgabat: 'Aschgabat', Ulaanbaatar: 'Ulan Bator', Dhaka: 'Dakka', Singapore: 'Singapur', Pyongyang: 'Pjöngjang', 'Cape Town': 'Kapstadt', 'San José': 'San Jose', Asunción: 'Asuncion', Bogotá: 'Bogota', Brazzaville: 'Brazzaville', Yaoundé: 'Jaunde', Djibouti: 'Dschibuti', Bishkek: 'Bischkek', Dushanbe: 'Duschanbe', Sanaa: 'Sanaa', Muscat: 'Maskat', 'Abu Dhabi': 'Abu Dhabi', 'Kuwait City': 'Kuwait-Stadt', Tbilisi: 'Tiflis', Chisinau: 'Chișinău', Edinburgh: 'Edinburgh', Colombo: 'Colombo', Kathmandu: 'Kathmandu', 'Phnom Penh': 'Phnom Penh', Naypyidaw: 'Naypyidaw', 'Kuala Lumpur': 'Kuala Lumpur', Vientiane: 'Vientiane', Hanoi: 'Hanoi', Jakarta: 'Jakarta', Manila: 'Manila', Seoul: 'Seoul', Taipei: 'Taipeh', Nur: 'Nur', Astana: 'Astana', Valletta: 'Valletta', Bern: 'Bern', Sarajevo: 'Sarajevo', Zagreb: 'Zagreb', Ljubljana: 'Laibach', Bratislava: 'Pressburg', Tallinn: 'Reval', Riga: 'Riga', Vilnius: 'Wilna', 'Saint Petersburg': 'Sankt Petersburg', 'Port Louis': 'Port Louis', Antananarivo: 'Antananarivo', Windhoek: 'Windhuk', Kigali: 'Kigali', Kampala: 'Kampala' };
const capItems = []; const capByLetter = {};
for (const c of countries) for (const cap of c.capital) { const names = [cap, CAP_DE[cap]].filter(Boolean); const it = { names, tier: cTier(c), country: c }; capItems.push(it); (capByLetter[cap[0].toUpperCase()] ??= []).push(it); }
add('gen-capital-world', 'geography', 'Name the capital city of any country', 'Nenne die Hauptstadt irgendeines Landes', capItems);
for (const [L, list] of Object.entries(capByLetter)) if (list.length >= 8 && /[A-Z]/.test(L))
  add(`gen-cap-${L}`, 'geography', `Name a capital city that starts with “${L}”`, `Nenne eine Hauptstadt, die mit „${L}“ beginnt`, list);
// ---------- cities ----------
const CITY_DE = { Vienna: 'Wien', Munich: 'München', Cologne: 'Köln', Milan: 'Mailand', Naples: 'Neapel', Venice: 'Venedig', Florence: 'Florenz', Genoa: 'Genua', Turin: 'Turin', Prague: 'Prag', Warsaw: 'Warschau', Moscow: 'Moskau', 'Saint Petersburg': 'Sankt Petersburg', Athens: 'Athen', Lisbon: 'Lissabon', Brussels: 'Brüssel', Copenhagen: 'Kopenhagen', Geneva: 'Genf', Basel: 'Basel', Lucerne: 'Luzern', Zurich: 'Zürich', Nuremberg: 'Nürnberg', Hanover: 'Hannover', Kyiv: 'Kiew', Cairo: 'Kairo', Tokyo: 'Tokio', Beijing: 'Peking', Seville: 'Sevilla', 'Rome': 'Rom', Bucharest: 'Bukarest', Belgrade: 'Belgrad', Gdansk: 'Danzig', Wroclaw: 'Breslau', Krakow: 'Krakau', Kaliningrad: 'Königsberg', Istanbul: 'Istanbul', 'New York City': 'New York', Marseille: 'Marseille', Lyon: 'Lyon', Gothenburg: 'Göteborg', 'Mumbai': 'Mumbai', Bombay: 'Bombay', Mecca: 'Mekka', Damascus: 'Damaskus', Baghdad: 'Bagdad', Tehran: 'Teheran', Edinburgh: 'Edinburgh', Bruges: 'Brügge', Antwerp: 'Antwerpen', 'The Hague': 'Den Haag', Luxembourg: 'Luxemburg', Salzburg: 'Salzburg', Innsbruck: 'Innsbruck', Bolzano: 'Bozen', Trieste: 'Triest', Gorizia: 'Görz', Ljubljana: 'Laibach', Bratislava: 'Pressburg', Brno: 'Brünn', Plzen: 'Pilsen', Oslo: 'Oslo', Reykjavik: 'Reykjavik', 'Mexico City': 'Mexiko-Stadt', Havana: 'Havanna', 'Rio de Janeiro': 'Rio de Janeiro', 'Cape Town': 'Kapstadt', Singapore: 'Singapur', Hong: 'Hong', 'Hong Kong': 'Hongkong', Mogadishu: 'Mogadischu', Khartoum: 'Khartum', 'Addis Ababa': 'Addis Abeba', Algiers: 'Algier', Tunis: 'Tunis', Tripoli: 'Tripolis', Nairobi: 'Nairobi' };
const CITY_EN = Object.fromEntries(Object.entries(CITY_DE).map(([e, d]) => [d, e])); CITY_EN['Köln'] = 'Cologne'; CITY_EN['Nürnberg'] = 'Nuremberg'; CITY_EN['Zürich'] = 'Zurich'; CITY_EN['Wien'] = 'Vienna'; CITY_EN['München'] = 'Munich';
const altNames = c => [c.name, CITY_DE[c.name], CITY_EN[c.name]].filter(Boolean);
const cityAll = cities.filter(c => c.population >= 10000 && ok(c.name)).sort((a, b) => b.population - a.population);
// global: top 4000 by population, de-duplicated by name
{
  const seen = new Set(); const items = []; let rank = 0;
  for (const c of cityAll) { const k = c.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); rank++; if (rank > 4000) break;
    const tier = rank <= 60 ? 0 : rank <= 300 ? 2 : rank <= 1000 ? 3 : rank <= 2800 ? 4 : 5; items.push({ names: altNames(c), tier }); }
  add('gen-city-world', 'geography', 'Name a city anywhere in the world', 'Nenne irgendeine Stadt auf der Welt', items);
}
// per country (top 35 countries with many cities)
const perCountry = {}; for (const c of cityAll) (perCountry[c.country] ??= []).push(c);
const ccList = Object.entries(perCountry).filter(([, l]) => l.length >= 20).sort((a, b) => b[1].length - a[1].length).slice(0, 70);
for (const [cc, list] of ccList) {
  const co = byCode[cc]; if (!co) continue;
  const seen = new Set(); const items = []; let rank = 0;
  for (const c of list) { const k = c.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); rank++; if (rank > 260) break; }
  const n = seen.size; seen.clear(); rank = 0;
  for (const c of list) { const k = c.name.toLowerCase(); if (seen.has(k)) continue; seen.add(k); rank++; if (rank > 260) break;
    const f = rank / n; const tier = rank <= 3 ? 0 : f <= 0.12 ? 2 : f <= 0.4 ? 3 : f <= 0.92 ? 4 : 5; items.push({ names: altNames(c), tier }); }
  const the = ['US', 'GB', 'NL', 'CZ', 'AE', 'PH'].includes(cc) ? 'the ' : '';
  const deArt = { US: 'in den USA', GB: 'im Vereinigten Königreich', NL: 'in den Niederlanden', CZ: 'in Tschechien', AE: 'in den Vereinigten Arabischen Emiraten', PH: 'auf den Philippinen', CH: 'in der Schweiz', TR: 'in der Türkei', DO: 'in der Dominikanischen Republik' }[cc] ?? `in ${co.de}`;
  add(`gen-city-${cc.toLowerCase()}`, 'geography', `Name a city in ${the}${co.en}`, `Nenne eine Stadt ${deArt}`, items);
}
// ---------- languages ----------
const TOP = 'en zh hi es fr ar bn pt ru ur id de ja sw mr te tr ta vi ko it th'.split(' ');
const MID = 'nl el sv ro cs hu da fi nb no he fa ms pl uk bg sr hr sk sl lt lv et ca eu ga cy is mt af sq hy ka az kk uz mn ne si km lo my fil tl pa kn ml gu or am so ha yo zu xh ig la eo'.split(' ');
const official = new Set(); for (const c of countries) for (const l of Object.values(c.languages)) official.add(l.toLowerCase());
const langs = []; for (const [code, name] of Object.entries(langEn)) {
  if (/[-_]|root|und|mis|mul|zxx/.test(code) || code.length > 3 || !ok(name)) continue;
  const deName = langDe[code]; const names = [name, deName && deName !== name ? deName : null].filter(Boolean);
  const tier = TOP.includes(code) ? 0 : MID.includes(code) ? 2 : official.has(name.toLowerCase()) ? 3 : code.length === 2 ? 4 : 5; langs.push({ names, tier });
}
add('gen-language', 'words', 'Name a language', 'Nenne eine Sprache', langs);
// ---------- currencies ----------
const MAJOR = 'USD EUR GBP JPY CHF CNY INR RUB BRL CAD AUD MXN'.split(' '); const USED = new Set(Object.values(Object.fromEntries(countries.flatMap(c => Object.keys(c.currencies).map(k => [k, 1])))).length ? countries.flatMap(c => Object.keys(c.currencies)) : []);
const curs = []; for (const [code, v] of Object.entries(curEn)) {
  const en = v.displayName, de = curDe[code]?.displayName; if (!ok(en) || /\d/.test(en)) continue;
  const tier = MAJOR.includes(code) ? 0 : USED.has(code) ? 3 : 5; curs.push({ names: [en, de && de !== en ? de : null, code].filter(Boolean), tier });
}
add('gen-currency', 'geography', 'Name a currency of the world (current or historic)', 'Nenne eine Währung der Welt (aktuell oder historisch)', curs);
// ---------- Pokémon (rarity by generation) ----------
const ICON = new Set(['Pikachu', 'Charizard', 'Bulbasaur', 'Squirtle', 'Charmander', 'Eevee', 'Mewtwo', 'Mew', 'Snorlax', 'Gengar', 'Jigglypuff', 'Meowth', 'Psyduck', 'Togepi', 'Lucario', 'Gyarados']);
const en = pokemon.all('en'), de = pokemon.all('de');
const gen = i => i <= 151 ? 1 : i <= 251 ? 2 : i <= 386 ? 3 : i <= 493 ? 4 : i <= 649 ? 5 : i <= 721 ? 6 : i <= 809 ? 7 : i <= 905 ? 8 : 9;
const pk = en.map((n, i) => ({ n, d: de[i], dex: i + 1, g: gen(i + 1) })).filter(p => ok(p.n));
const pTier = p => ICON.has(p.n) ? 0 : p.g === 1 ? 2 : p.g <= 4 ? 3 : p.g <= 6 ? 4 : 5;
add('gen-pokemon', 'culture', 'Name a Pokémon', 'Nenne ein Pokémon', pk.map(p => ({ names: [p.n, p.d !== p.n ? p.d : null].filter(Boolean), tier: pTier(p) })));
const GEN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
for (let g = 1; g <= 9; g++) add(`gen-pokemon-g${g}`, 'culture', `Name a Generation ${GEN[g - 1]} Pokémon`, `Nenne ein Pokémon der Generation ${GEN[g - 1]}`, pk.filter(p => p.g === g).map(p => ({ names: [p.n, p.d !== p.n ? p.d : null].filter(Boolean), tier: pTier(p) })));
const pkLetter = {}; for (const p of pk) (pkLetter[p.n[0].toUpperCase()] ??= []).push(p);
for (const [L, list] of Object.entries(pkLetter)) if (list.length >= 25 && /[A-Z]/.test(L)) add(`gen-pokemon-${L}`, 'culture', `Name a Pokémon whose English name starts with “${L}”`, `Nenne ein Pokémon, dessen englischer Name mit „${L}“ beginnt`, list.map(p => ({ names: [p.n, p.d !== p.n ? p.d : null].filter(Boolean), tier: pTier(p) })));

const header = `// GENERATED by scripts/gen-data.mjs from open data packages — do not edit by hand (re-run the script).\n// Sources: world-countries, i18n-iso-countries, all-the-cities (GeoNames), pokemon, Unicode CLDR. Rarity = mechanical rank rules (see docs/research/scoring_system.md).\nimport type { QuestionDef } from '../shared/types';\n`;
writeFileSync(new URL('../data/generated.ts', import.meta.url), header + 'export const GENERATED: QuestionDef[] = ' + JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + ';\n');
console.log('questions', out.length, 'answers', out.reduce((n, q) => n + q.answers.split(/[|,]/).filter(s => s.trim()).length, 0));
