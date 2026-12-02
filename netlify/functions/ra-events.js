// Fetches JOCHI's upcoming and past events from Resident Advisor.
// RA's GraphQL API is undocumented and unofficial; it may change without notice.

const RA_GRAPHQL_URL = 'https://ra.co/graphql';
const RA_SLUG = 'jochi';
const TIMEOUT_MS = 8000;

const EVENT_FIELDS = `
  id
  title
  date
  contentUrl
  venue {
    name
    area { name country { name } }
  }
`;

const QUERY = `
  query ArtistEvents($slug: String!) {
    artist(slug: $slug) {
      upcoming: events(type: FROMDATE, limit: 20) { ${EVENT_FIELDS} }
      past: events(type: PREVIOUS, limit: 20) { ${EVENT_FIELDS} }
    }
  }
`;

const isValidDate = date =>
  typeof date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(date) && !Number.isNaN(Date.parse(date));

function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

exports.handler = async event => {
  if (event.rawQuery) return json(400, { error: 'Query parameters are not supported' });

  try {
    const res = await fetch(RA_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { slug: RA_SLUG } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`RA responded with HTTP ${res.status}`);

    const { data, errors } = await res.json();
    const hasErrors = errors?.length > 0;
    if (hasErrors) console.error('ra-events: RA GraphQL errors:', errors.map(e => e.message).join('; '));

    const artist = data?.artist;
    if (!artist) throw new Error('RA response did not include artist data');

    // GraphQL can return partial data alongside errors: serve what's usable, cached only briefly.
    if (hasErrors && !Array.isArray(artist.upcoming) && !Array.isArray(artist.past)) {
      throw new Error('RA returned errors and no event lists');
    }

    const usable = list => (Array.isArray(list) ? list.filter(ev => ev && ev.id && isValidDate(ev.date)) : []);
    return json(
      200,
      { upcoming: usable(artist.upcoming), past: usable(artist.past) },
      { 'Cache-Control': hasErrors ? 'public, max-age=0, s-maxage=60' : 'public, max-age=0, s-maxage=3600' },
    );
  } catch (err) {
    console.error('ra-events:', err);
    return json(502, { error: 'Failed to fetch events' });
  }
};
