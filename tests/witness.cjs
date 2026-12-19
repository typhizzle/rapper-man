// Checks snitch rates and tiers without a browser.
(async () => {
  const { willSnitch } = await import('../src/systems/witness.js');
  const { TIERS, ROSTER_LISTS } = await import('../src/data/roster.js');
  const rate = (district, crime) => { let n = 0; const N = 200000; for (let i = 0; i < N; i++) if (willSnitch({ id: i, district }, 'houston', crime)) n++; return (100 * n / N).toFixed(2) + '%'; };
  console.log('hood ordinary', rate('hood', 'ordinary'), '| hood murder', rate('hood', 'murder'), '| suburbs ordinary', rate('suburbs', 'ordinary'), '| suburbs murder', rate('suburbs', 'murder'));
  console.log('same person same answer:', willSnitch({ id: 42, district: 'hood' }, 'houston', 'murder') === willSnitch({ id: 42, district: 'hood' }, 'houston', 'murder'));
  console.log('tiers:', TIERS.map(t => t.name).join(' < '), '| total', TIERS.reduce((a, t) => a + t.start, 0));
  console.log('All-Timers list tier:', ROSTER_LISTS.find(l => l.id === 'alltimers').tier);
})();
