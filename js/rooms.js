// Guest rooms share the classic caller, with their own fixed pace and pattern.
export const ROOMS = [
  { id: 'firefly-court', title: 'Firefly Court', pattern: 'corners', encore: 'any-line', pace: 5000, seed: 7114, theme: 'ember' },
  { id: 'moon-bridge', title: 'Moon Bridge', pattern: 'diagonal', encore: 'x-shape', pace: 6500, seed: 23563, theme: 'river' },
  { id: 'lotus-terrace', title: 'Lotus Terrace', pattern: 'any-line', encore: 'two-lines', pace: 4000, seed: 19528, theme: 'jade' },
];

export function monthlyRoom(day) {
  const month = day.slice(0, 7);
  const [year, number] = month.split('-').map(Number);
  const cycle = year * 12 + number - 1;
  const base = ROOMS[cycle % ROOMS.length];
  return { ...base, id: 'featured-' + month, seed: (base.seed + cycle * 997) >>> 0, month };
}

// Claims a finished round adds to the weekly league: every room claim, or one for
// a won ordinary round. Lessons and practice are not ranked play, so they add none.
export function leagueClaimsFor(state, mode, won) {
  if (state?.hall) return state.hall.claims.length;
  return won && mode !== 'learn' && mode !== 'practice' ? 1 : 0;
}

export function mondayOf(day) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
