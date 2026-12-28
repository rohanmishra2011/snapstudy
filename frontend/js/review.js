// SnapStudy: when each flashcard comes back. A card you know comes back after 1 day, then 3, 7 and 16 days, and every
// 16 days after that. A card you miss comes back the next day and starts again. Each card keeps three things:
// step (how many gaps it has passed), due (the day it comes back) and on (the day it was last marked).
(() => {
  const GAPS = [1, 3, 7, 16];
  const pad = (n) => String(n).padStart(2, '0');
  const day = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;   // the student's own date, not UTC
  const later = (from, n) => { const [y, m, d] = from.split('-').map(Number); return day(new Date(y, m - 1, d + n)); };

  // cards learnt before this existed have no date yet, so they are due straight away
  const isDue = (c, today = day()) => (c.due ? c.due <= today : c.known === true);

  function mark(c, known, today = day()) {
    if (!known) Object.assign(c, { step: 0, due: later(today, 1) });
    else if (c.on === today && c.due) { /* the first answer of the day decides: a card missed today still comes back tomorrow */ }
    else if (!isDue(c, today) && c.due) { /* looked at early: its day doesn't move */ }
    else { c.step = Math.min((c.step || 0) + 1, GAPS.length); c.due = later(today, GAPS[c.step - 1]); }
    c.known = known; c.on = today;
    return c;
  }

  // the next day anything comes back, and how many cards come back that day
  function next(cards, today = day()) {
    const dates = cards.map((c) => c.due).filter((d) => d && d > today).sort();
    return dates.length ? { due: dates[0], count: dates.filter((d) => d === dates[0]).length } : null;
  }
  const when = (due, today = day()) => {
    if (due === later(today, 1)) return 'tomorrow';
    const [y, m, d] = due.split('-').map(Number);
    return `on ${new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`;
  };
  const Review = { GAPS, day, later, isDue, mark, next, when };
  if (typeof module !== 'undefined') module.exports = Review; else window.Review = Review;
})();
