// Your life story: the things that happened to you, by age (shown on the Life screen).
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { dayIndex, playerAge } from './calendar.js';

export function ensureJournal(s = game.state) {
  if (s.journal) return s.journal;
  s.journal = []; const age = (d) => s.player.age + Math.floor(d / 365);
  for (const r of ((s.music && s.music.releases) || []).slice(0, 60)) s.journal.push({ day: r.day, age: age(r.day), icon: '💿', text: `You released "${r.title}".` });
  s.journal.unshift({ day: 0, age: s.player.age, icon: '🎤', text: `You set out to become a rapper as ${s.player.artistName}.` });
  return s.journal;
}
export function log(icon, text) {
  const s = game.state; if (!s) return; const j = ensureJournal(s), last = j[j.length - 1];
  if (last && last.text === text && last.day === dayIndex()) return;
  j.push({ day: dayIndex(), age: playerAge(), icon, text }); if (j.length > 400) j.splice(1, j.length - 400);
}
bus.on('released', ({ rel }) => log('💿', `You released "${rel.title}".`));
bus.on('battle', ({ won }) => log('⚔️', won ? 'You won a rap battle.' : 'You lost a rap battle.'));
bus.on('certified', ({ title, cert }) => log('📀', `"${title}" went ${cert}.`));
bus.on('chartMoment', ({ title, pos, chart }) => log('📈', `"${title}" hit #${pos} on the ${chart}.`));
bus.on('goalDone', ({ goal }) => log('⭐', `Goal reached: ${goal.title}.`));
bus.on('arrested', () => log('🚔', 'You got arrested.'));
bus.on('rivalPassed', ({ you, r }) => log('🆚', you ? `You passed your rival ${r.name}.` : `Your rival ${r.name} passed you.`));
bus.on('journal', ({ icon, text }) => log(icon, text));
