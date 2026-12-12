const DAY = 86_400_000;
const label = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export const gameDateMonth = (day: number) => {
  const date = new Date(day * DAY);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
};
const monthStart = (month: number) => Date.UTC(Math.floor(month / 12), month % 12, 1) / DAY;
export const gameMonthLabel = (month: number) => label.format(monthStart(month) * DAY);
export function gameMonthCells(month: number) {
  const start = monthStart(month), end = monthStart(month + 1);
  const leading = (new Date(start * DAY).getUTCDay() + 6) % 7;
  const length = Math.ceil((end - start + leading) / 7) * 7;
  return Array.from({ length }, (_, i) => {
    const day = start - leading + i;
    return { day, number: new Date(day * DAY).getUTCDate(), inMonth: day >= start && day < end };
  });
}
export function seasonMonthBounds(date: number, lastGame: number) {
  const first = gameDateMonth(date);
  return { first, last: Math.max(first + 11, gameDateMonth(lastGame)) };
}
