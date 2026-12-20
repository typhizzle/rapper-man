// Pregnancy -> birth: a baby on the way is born after ~9 months of simmed time, and the save keeps it.
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const rel = await import('../src/systems/relations.js'); const sim = await import('../src/systems/sim.js'); await import('../src/systems/economy.js');
  const music = await import('../src/systems/music.js'); const cal = await import('../src/systems/calendar.js');
  game.state = newGameState({ artistName: 'Dad', age: 25, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 99999 });
  music.ensureMusic(); rel.ensureSocial(game.state);
  const s = game.state; s.contacts.k1 = { key: 'k1', name: 'Nia Brooks', status: 'married', romance: 90, trust: 80, loyalty: 80, friendship: 70, memories: [] };
  let tries = 0, res; while (!s.family.pregnancy && tries < 60) { res = rel.tryForBaby('k1'); tries++; if (!s.family.pregnancy) { cal.advance(24 * 60); s.contacts.k1.romance = 90; } }
  console.log('pregnant after', tries, 'tries:', res.text, 'due day', s.family.pregnancy?.dueDay, 'today', cal.dayIndex());
  for (let m = 0; m < 10 && !s.children.length; m++) { sim.simDays(30, 'rest'); s.contacts.k1.romance = 90; s.contacts.k1.lastDateDay = cal.dayIndex(); }
  const kid = s.children[0];
  console.log(kid ? `BABY PASS born day ${kid.bornDay}: ${kid.name} (${kid.gender}), pregnancy cleared: ${!s.family.pregnancy}` : 'BABY FAIL no child born', '| status still', s.contacts.k1.status);
  const back = JSON.parse(JSON.stringify(s)); console.log('survives save JSON:', back.children.length === 1);
})();
