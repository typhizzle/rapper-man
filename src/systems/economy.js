// Money: cash, a ledger of every transaction, weekly rent tied to the player's home.
import { game } from '../core/state.js';
import { bus } from '../core/events.js';
import { homeInfo } from './property.js';
import { dayIndex } from './calendar.js';

export function cash() { return game.state.finances.cash; }
export function canAfford(n) { return game.state.finances.cash >= n; }
export function transact(amount, label) {
  const f = game.state.finances;
  f.cash = Math.round((f.cash + amount) * 100) / 100;
  f.ledger.push({ day: dayIndex(), label, amount });
  if (f.ledger.length > 400) f.ledger.splice(0, f.ledger.length - 400);
  bus.emit('money', { amount, label });
}
export function spend(amount, label) { if (!canAfford(amount)) return false; transact(-amount, label); return true; }
export function money(n) { const neg = n < 0; return (neg ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US'); }

// Rent is charged every Monday. If the player can't pay, it becomes debt (cash goes negative).
bus.on('newWeek', ({ week }) => {
  const s = game.state; const home = homeInfo(s); if (!home || !home.rentWeekly) return;
  transact(-home.rentWeekly, `Rent — ${home.name} (week ${week})`);
  s.finances.rentPaidThroughWeek = week;
  bus.emit('toast', s.finances.cash < 0 ? `Rent ${money(home.rentWeekly)} charged — you're in debt` : `Rent ${money(home.rentWeekly)} paid`);
});
