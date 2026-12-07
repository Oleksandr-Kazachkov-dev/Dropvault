/** Page URL params (shareable, survive reload) to `GET /api/offers` params. */
export function toOfferQuery(params: URLSearchParams): string {
  const query = new URLSearchParams();
  for (const name of ['q', 'gameId', 'category']) {
    const value = params.get(name);
    if (value) query.set(name, value);
  }
  setDay(query, 'opensFrom', params.get('from'), '00:00:00.000');
  setDay(query, 'opensTo', params.get('to'), '23:59:59.999');
  if (params.get('live') === '1') query.set('liveOnly', 'true');
  return query.toString();
}

/** A picked day means that whole day where the player is. */
function setDay(
  query: URLSearchParams,
  name: string,
  day: string | null,
  time: string,
): void {
  const date = new Date(`${day}T${time}`);
  if (day && !Number.isNaN(date.getTime())) {
    query.set(name, date.toISOString());
  }
}
