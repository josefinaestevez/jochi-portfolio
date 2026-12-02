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

function json(statusCode, body, headers = {}) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  };
}

exports.handler = async () => {
  try {
    const res = await fetch(RA_GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUERY, variables: { slug: RA_SLUG } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`RA responded with HTTP ${res.status}`);

    const { data, errors } = await res.json();
    if (errors?.length) {
      // GraphQL can return partial data alongside errors; only fail if nothing usable came back.
      console.error('ra-events: RA GraphQL errors:', errors.map(e => e.message).join('; '));
    }

    const artist = data?.artist;
    if (!artist) throw new Error('RA response did not include artist data');

    const usable = list => (Array.isArray(list) ? list.filter(ev => ev && ev.id && ev.date) : []);
    return json(
      200,
      { upcoming: usable(artist.upcoming), past: usable(artist.past) },
      { 'Cache-Control': 'public, max-age=0, s-maxage=3600' },
    );
  } catch (err) {
    console.error('ra-events:', err);
    return json(502, { error: 'Failed to fetch events' });
  }
};
