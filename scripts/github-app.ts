import { createSign } from 'node:crypto';
import type { GitAccess, GitTransport } from './git-source';

/** A GitHub App installed by a course author: read-only access to the repositories they selected. */
export type AppCredentials = { appId: string; privateKey: string };

export class AppAccessError extends Error {
  constructor(message: string) { super(message); this.name = 'AppAccessError'; }
}

export function credentialsFromEnv(env: Record<string, string | undefined> = process.env): AppCredentials | null {
  const appId = env.BOOKMD_APP_ID?.trim();
  const privateKey = env.BOOKMD_APP_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
  return appId && privateKey ? { appId, privateKey } : null;
}

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url');

/** Short-lived (max 10 minutes) token that identifies the app itself. */
export function appJwt(credentials: AppCredentials, now = Date.now()): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({ iat: Math.floor(now / 1000) - 60, exp: Math.floor(now / 1000) + 540, iss: credentials.appId }));
  const signature = createSign('RSA-SHA256').update(`${header}.${payload}`).sign(credentials.privateKey);
  return `${header}.${payload}.${base64url(signature)}`;
}

const api = 'https://api.github.com';
const headers = (jwt: string) => ({ Authorization: `Bearer ${jwt}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'bookmd' });

/** Installation token for one repository with read-only contents access. Never log the result. */
export async function installationToken(credentials: AppCredentials, source: { owner: string; repo: string }, fetcher: typeof fetch = fetch, now = Date.now()): Promise<string> {
  const jwt = appJwt(credentials, now);
  const found = await fetcher(`${api}/repos/${source.owner}/${source.repo}/installation`, { headers: headers(jwt) });
  if (found.status === 404) throw new AppAccessError(`the BookMD GitHub App is not installed on ${source.owner}/${source.repo} (or the repository does not exist); ask the course author to install it and select this repository`);
  if (found.status === 401) throw new AppAccessError('the GitHub App credentials were rejected (check BOOKMD_APP_ID and BOOKMD_APP_PRIVATE_KEY)');
  if (!found.ok) throw new AppAccessError(`GitHub answered ${found.status} while looking for the app installation`);
  const { id } = await found.json() as { id: number };
  const created = await fetcher(`${api}/app/installations/${id}/access_tokens`, {
    method: 'POST', headers: { ...headers(jwt), 'Content-Type': 'application/json' },
    body: JSON.stringify({ repositories: [source.repo], permissions: { contents: 'read' } })
  });
  if (!created.ok) throw new AppAccessError(`GitHub refused an access token for ${source.owner}/${source.repo} (${created.status}); the app installation may be suspended or lack Contents: read access`);
  return (await created.json() as { token: string }).token;
}

/** Git access with a ready token. The token reaches Git through the environment, never argv or the URL. */
function tokenAccess(transport: GitTransport, source: { owner: string; repo: string }, token: string): GitAccess {
  // On GitHub Actions this makes the runner mask the token in every log line, in case anything ever prints it.
  if (process.env.GITHUB_ACTIONS === 'true') console.log(`::add-mask::${token}`);
  const header = `AUTHORIZATION: basic ${Buffer.from(`x-access-token:${token}`).toString('base64')}`;
  return { url: transport.url(source), env: { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_0: header } };
}

/** Adds app-authenticated access to a transport. */
export function withApp(transport: GitTransport, credentials: AppCredentials, fetcher: typeof fetch = fetch): GitTransport {
  return {
    ...transport,
    async authenticate(source): Promise<GitAccess> {
      return tokenAccess(transport, source, await installationToken(credentials, source, fetcher));
    }
  };
}

/**
 * Ready, short-lived tokens per repository, as a registry issues them for a collection's private books:
 * `BOOKMD_TOKENS` is a JSON object `{ "owner/repo": "token" }`. Keys are matched case-insensitively.
 */
export function tokensFromEnv(env: Record<string, string | undefined> = process.env): Map<string, string> | null {
  const raw = env.BOOKMD_TOKENS?.trim();
  if (!raw) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { throw new AppAccessError('BOOKMD_TOKENS is not valid JSON (expected { "owner/repo": "token" })'); }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new AppAccessError('BOOKMD_TOKENS must be a JSON object { "owner/repo": "token" }');
  const tokens = new Map<string, string>();
  for (const [repo, token] of Object.entries(parsed)) if (typeof token === 'string' && token) tokens.set(repo.toLowerCase(), token);
  return tokens.size ? tokens : null;
}

/** Adds access with ready tokens to a transport; a repository without a token goes to `fallback` (the App), if any. */
export function withTokens(transport: GitTransport, tokens: Map<string, string>, fallback?: GitTransport): GitTransport {
  return {
    ...transport,
    async authenticate(source): Promise<GitAccess> {
      const token = tokens.get(`${source.owner}/${source.repo}`.toLowerCase());
      if (token) return tokenAccess(transport, source, token);
      if (fallback?.authenticate) return fallback.authenticate(source);
      throw new AppAccessError(`BOOKMD_TOKENS has no token for ${source.owner}/${source.repo}`);
    }
  };
}
