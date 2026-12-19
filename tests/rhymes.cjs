// Rhyme engine test: the owner's examples must rhyme; unrelated endings must not.
const zlib = require('zlib'), fs = require('fs');
(async () => {
  const ph = await import('../src/music/phonetics.js');
  console.log('dictionary words:', ph.loadDictFromText(zlib.gunzipSync(fs.readFileSync(__dirname + '/../assets/cmu.bin')).toString()));
  const should = [
    ['orange', 'door hinge'], ['orange', 'pour binge'], ['orange', 'pour bins'], ['orange', '4 hens'], ['orange', 'score in'],
    ['orange', 'pour it'], ['orange', 'score it'], ['orange', 'I tore it'], ['orange', "it's a Taurus"], ['orange', "I'm the Mandalorian"],
    ['door hinge', 'four hens'], ['pour it', 'score it'], ['door', 'floor'], ['reason', 'season'], ['night', 'light'], ['money', 'honey'],
    ['rhyme', 'time'], ['change', 'range'], ['streetlights', 'sleep tight'], ['degree', 'tee'], ['show', 'row'], ['the sky', 'fly'],
    ['lyrical miracle', 'spiritual'], ['mama', 'drama'], ['sauce', 'boss'], ['reason', 'people'], ['dollar', 'holla'], ['Houston', 'losing'],
  ];
  const shouldNot = [['orange', 'table'], ['orange', 'banana'], ['door', 'table'], ['night', 'money'], ['reason', 'table'], ['people', 'orange'], ['cash', 'money'], ['lamp', 'car'], ['orange', 'sing'], ['street', 'house'], ['love', 'mind']];
  let pass = 0, fail = 0;
  const show = (a, b, want) => { const r = ph.compareEndings(a.split(' '), b.split(' ')); const ok = want ? r.strength >= 0.6 : r.strength < 0.6; ok ? pass++ : fail++; console.log((ok ? 'ok  ' : 'FAIL') + ` ${a} / ${b}`.padEnd(42), r.type.padEnd(8), 'syllables', r.syl, 'score', r.score.toFixed(2)); };
  console.log('--- should rhyme'); for (const [a, b] of should) show(a, b, true);
  console.log('--- should NOT rhyme'); for (const [a, b] of shouldNot) show(a, b, false);
  console.log('internal:', JSON.stringify(ph.internalRhymes('I tore it on the floor and then I poured it on the door hinge')));
  console.log(fail ? `RHYMES FAIL (${fail} wrong, ${pass} right)` : `RHYMES PASS (${pass}/${pass})`);
})();
