// Weddings on a chosen date with guests and vows; missing it; babies born on the exact due date with chosen names.
(async () => {
  const { game, newGameState, defaultAppearance } = await import('../src/core/state.js');
  const rel = await import('../src/systems/relations.js'); const sim = await import('../src/systems/sim.js'); await import('../src/systems/economy.js');
  const music = await import('../src/systems/music.js'); const cal = await import('../src/systems/calendar.js'); const ag = await import('../src/systems/agenda.js');
  let fails = 0; const ok = (l, c, x = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', l, x); };
  const fresh = () => { game.state = newGameState({ artistName: 'W', age: 25, personality: 'hustler', genre: 'trap', appearance: defaultAppearance(), cityId: 'houston', homeType: 'apartment', cash: 99999 }); music.ensureMusic(); rel.ensureSocial(game.state);
    const s = game.state; s.contacts.k1 = { key: 'k1', name: 'Nia Brooks', status: 'engaged', romance: 90, trust: 80, loyalty: 80, friendship: 70, notes: [] }; s.contacts.f1 = { key: 'f1', name: 'Dre Cole', status: 'none', romance: 0, trust: 50, loyalty: 40, friendship: 40, notes: [] }; return s; };
  let s = fresh();
  ok('classic too soon refused', !rel.planWedding('k1', 'classic', cal.dayIndex() + 5, false, []).ok);
  const day = cal.dayIndex() + 40; const r = rel.planWedding('k1', 'classic', day, true, ['f1']); ok('planned', r.ok, r.text);
  ok('on agenda', ag.items().some((i) => i.kind === 'wedding' && i.day === day));
  const st = sim.simToNextEvent('rest', {}, ag.stopReason); ok('sim stops on wedding day', cal.dayIndex() === day, `${st.stopReason} day ${cal.dayIndex()} vs ${day}`);
  const a = rel.attendWedding('heartfelt'); ok('married at ceremony', s.contacts.k1.status === 'married' && a.ok, a.text);
  ok('guest got closer', s.contacts.f1.friendship > 40 && s.contacts.f1.notes.some((n) => /wedding/.test(n)));
  // Missed wedding (not simming): day passes without attending.
  s = fresh(); const d2 = cal.dayIndex() + 4; rel.planWedding('k1', 'courthouse', d2, false, []); cal.advance((d2 - cal.dayIndex() + 1) * 1440);
  ok('missed wedding hurts', s.contacts.k1.status !== 'married' && s.contacts.k1.trust < 80 && !s.family.plannedWedding, `status ${s.contacts.k1.status} trust ${s.contacts.k1.trust}`);
  // Baby: exact due day + chosen name.
  s = fresh(); s.contacts.k1.status = 'married'; let n = 0; while (!s.family.pregnancy && n++ < 80) { rel.tryForBaby('k1'); if (!s.family.pregnancy) { cal.advance(1440); s.contacts.k1.romance = 90; } }
  const P = s.family.pregnancy; rel.nameBaby('male', 'Junior'); rel.nameBaby('female', 'Queen');
  while (!s.children.length && cal.dayIndex() < P.dueDay + 3) { sim.simToNextEvent('rest', {}, ag.stopReason); s.contacts.k1.romance = 90; s.contacts.k1.lastDateDay = cal.dayIndex(); }
  const kid = s.children[0];
  ok('born on exact due day', kid && kid.bornDay === P.dueDay && cal.dayIndex() === P.dueDay, kid && `born ${kid.bornDay} due ${P.dueDay} now ${cal.dayIndex()}`);
  ok('chosen name used', kid && kid.name === (kid.gender === 'male' ? 'Junior' : 'Queen'), kid && kid.name);
  console.log(fails ? `WEDDING FAIL (${fails})` : 'WEDDING PASS');
})();
