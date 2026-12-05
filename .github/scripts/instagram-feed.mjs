// Fetches the latest Instagram posts and writes them to assets/data/instagram.json.
// Run by .github/workflows/instagram.yml. Needs Node.js 18+ (built-in fetch).
//
// The token comes from the INSTAGRAM_TOKEN environment variable (a repository
// secret). It is never written to the output file or printed.

import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://graph.instagram.com';
const API_VERSION = 'v27.0';
// For albums, media_url is the first item's file, which may be a video, so
// the children are requested too to find a still image.
const FIELDS = 'id,media_type,media_url,thumbnail_url,permalink,children{media_type,media_url,thumbnail_url}';
const MAX_POSTS = 9;
// Ask for extra posts in case some have no usable image.
const FETCH_LIMIT = MAX_POSTS * 2;
const OUTPUT = 'assets/data/instagram.json';

// OAuthException code 190 means the token is invalid or expired.
const TOKEN_ERROR_CODE = 190;

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function instagramPermalink(value) {
  const href = httpsUrl(value);
  if (!href) return null;
  const host = new URL(href).hostname;
  return host === 'instagram.com' || host === 'www.instagram.com' ? href : null;
}

// Returns an https still image for a post or album item, or null.
function stillImage(item) {
  if (!item || typeof item !== 'object') return null;
  if (item.media_type === 'VIDEO') return httpsUrl(item.thumbnail_url);
  if (item.media_type === 'IMAGE') return httpsUrl(item.media_url);
  return null;
}

function albumImage(item) {
  const children = Array.isArray(item.children?.data) ? item.children.data : [];
  for (const child of children) {
    const image = stillImage(child);
    if (image) return image;
  }
  return null;
}

// Keeps only the fields the grid needs, and only https URLs.
export function sanitizePosts(data) {
  if (!Array.isArray(data)) throw new Error('Unexpected response: "data" is not an array');

  const posts = [];
  for (const item of data) {
    if (!item || typeof item !== 'object') continue;
    if (typeof item.id !== 'string' || !/^\d+$/.test(item.id)) continue;

    const isVideo = item.media_type === 'VIDEO';
    const image = item.media_type === 'CAROUSEL_ALBUM' ? albumImage(item) : stillImage(item);
    const permalink = instagramPermalink(item.permalink);
    if (!image || !permalink) continue;

    posts.push({ id: item.id, video: isVideo, image, permalink });
    if (posts.length === MAX_POSTS) break;
  }
  return posts;
}

class ApiError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

// Calls the API without ever including the URL (which holds the token) in errors.
async function getJson(path, params) {
  const url = new URL(path, API);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch (err) {
    throw new ApiError(`Request to ${path} failed: ${err.name}`);
  }

  const body = await res.json().catch(() => null);
  if (!res.ok || !body || body.error) {
    const error = body?.error ?? {};
    const detail = typeof error.message === 'string' ? `: ${error.message.slice(0, 200)}` : '';
    throw new ApiError(`${path} returned HTTP ${res.status}${detail}`, error.code);
  }
  return body;
}

function summary(line) {
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
}

// Escapes text for a workflow command so it can't end the line or start another command.
function escapeCommand(text) {
  return text.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

function annotate(level, message) {
  console.log(`::${level}::${escapeCommand(message)}`);
  summary(`- **${level}**: ${message}`);
}

function formatDate(secondsFromNow) {
  return new Date(Date.now() + secondsFromNow * 1000).toISOString().slice(0, 10);
}

// Extends the token's lifetime. Instagram only refreshes tokens that are at
// least 24 hours old and not expired. Returns the token to use for this run.
async function refreshToken(token) {
  let body;
  try {
    body = await getJson('/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: token });
  } catch (err) {
    // An invalid or expired token is reported by the media request below.
    if (err.code !== TOKEN_ERROR_CODE) {
      annotate(
        'warning',
        `Could not refresh the token (${err.message}). This is expected if the token is less than 24 hours old.`,
      );
    }
    return token;
  }

  const newToken = typeof body.access_token === 'string' ? body.access_token : '';
  const expiresIn = Number(body.expires_in);
  if (!newToken) {
    annotate('warning', 'The refresh response had no access_token. Using the stored token.');
    return token;
  }
  if (newToken !== token) console.log(`::add-mask::${newToken}`);

  if (newToken === token) {
    const expires = Number.isFinite(expiresIn) ? formatDate(expiresIn) : 'unknown';
    summary(`- Token refreshed. It is now valid until about ${expires}.`);
  } else {
    // A workflow can't update its own secrets, so the stored token was not extended.
    annotate(
      'warning',
      'Instagram returned a new token string, so the stored INSTAGRAM_TOKEN secret was not extended. ' +
        'Generate a new token and update the secret before the current one expires (60 days after it was created). ' +
        'See "Instagram feed" in the README.',
    );
  }
  return newToken;
}

async function main() {
  const token = (process.env.INSTAGRAM_TOKEN ?? '').trim();
  if (!token) {
    annotate('notice', 'INSTAGRAM_TOKEN secret is not set. Skipping the Instagram feed update.');
    return;
  }

  const activeToken = await refreshToken(token);

  let body;
  try {
    body = await getJson(`/${API_VERSION}/me/media`, {
      fields: FIELDS,
      limit: String(FETCH_LIMIT),
      access_token: activeToken,
    });
  } catch (err) {
    if (err.code === TOKEN_ERROR_CODE) {
      annotate(
        'error',
        'The Instagram token is invalid or expired. Generate a new one and update the INSTAGRAM_TOKEN secret (see the README).',
      );
    } else {
      annotate('error', `Could not fetch Instagram posts: ${err.message}`);
    }
    process.exitCode = 1;
    return;
  }

  const posts = sanitizePosts(body.data);
  if (!posts.length && body.data.length) {
    annotate('warning', `None of the ${body.data.length} posts returned had usable URLs. Keeping the current ${OUTPUT}.`);
    return;
  }
  mkdirSync(dirname(OUTPUT), { recursive: true });
  writeFileSync(OUTPUT, `${JSON.stringify({ posts }, null, 2)}\n`);
  summary(`- Wrote ${posts.length} post(s) to \`${OUTPUT}\`.`);
  console.log(`Wrote ${posts.length} post(s) to ${OUTPUT}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(err => {
    annotate('error', `Unexpected failure: ${err.message}`);
    process.exitCode = 1;
  });
}
