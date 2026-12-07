const venueClock = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function venueLocalTime(timestamp) {
  const parts = Object.fromEntries(venueClock.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function venueTimeToUtc(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error('Enter a date and time in Eastern Time.');
  }
  const asUtc = Date.parse(`${value}:00Z`);
  if (!Number.isFinite(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== value) {
    throw new Error('Enter a valid date and time.');
  }

  // Maryland uses UTC-4 in daylight time and UTC-5 in standard time.
  const matches = [4, 5].map(hours => asUtc + hours * 3_600_000)
    .filter(candidate => venueLocalTime(candidate) === value);
  if (matches.length === 0) throw new Error('That time is skipped when daylight saving time begins.');
  if (matches.length > 1) throw new Error('That time occurs twice when daylight saving time ends. Choose another time.');
  return new Date(matches[0]).toISOString();
}

export function createShowPlan({ name, start, end }) {
  const showId = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (!showId) throw new Error('Enter a show name containing a letter or number.');
  const startUtc = venueTimeToUtc(start);
  const endUtc = venueTimeToUtc(end);
  if (Date.parse(endUtc) <= Date.parse(startUtc)) throw new Error('End time must be after start time.');

  return {
    showId, startUtc, endUtc,
    steps: [{ pattern: 'rowByRow', offsetMs: 0, params: { direction: 'down', stepMs: 50, onMs: 100 } }],
  };
}
