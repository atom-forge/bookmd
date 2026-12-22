// The visitor statistics of a collection: its owner's own account at one service. Kept apart from the content pipeline
// so that the pages can import it cheaply.

export type Analytics = {
  provider: 'google' | 'plausible' | 'umami';
  /** Google: the measurement ID (`G-…`); Plausible: the script's name (`pa-…`) or the site's domain; Umami: the website ID. */
  id: string;
  /** Where the service's script comes from, without a closing slash; null for Google. */
  host: string | null;
};

const services = {
  google: { host: null, id: /^G-[A-Z0-9]{4,20}$/i, hint: 'a measurement ID such as G-AB12CD34EF' },
  plausible: { host: 'https://plausible.io', id: /^(pa-[\w-]{5,60}|(?=.{4,253}$)([a-z\d]([a-z\d-]*[a-z\d])?\.)+[a-z][a-z\d-]+)$/i, hint: 'the name in the script\'s address such as pa-AbC123, or the site\'s domain' },
  umami: { host: 'https://cloud.umami.is', id: /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i, hint: 'a website ID such as 1f0c3a52-7c1e-4b7e-9d53-0a2b4c6d8e10' }
} as const;

/**
 * The `analytics` of a collection's entry file: one of `google`, `plausible` and `umami` with its ID, and for the last
 * two an optional `host` (an https address, for a self-hosted one). Null when missing: nothing is loaded. Anything else
 * is a build error, so that a typo does not pass unnoticed.
 */
export function analyticsOf(value: unknown, file: string): Analytics | null {
  if (value === undefined || value === null) return null;
  const fail = (what: string): never => { throw new Error(`Invalid analytics in ${file}: ${what}`); };
  if (typeof value !== 'object' || Array.isArray(value)) fail('expected an object such as { google: G-AB12CD34EF }');
  const data = value as Record<string, unknown>;
  for (const key of Object.keys(data)) if (key !== 'host' && !Object.hasOwn(services, key)) fail(`unknown key ${key}`);
  const named = (Object.keys(services) as Analytics['provider'][]).filter(key => data[key] !== undefined && data[key] !== null);
  if (named.length !== 1) fail('name exactly one of google, plausible and umami');
  const provider = named[0], service = services[provider];
  const id = typeof data[provider] === 'string' ? (data[provider] as string).trim() : '';
  if (!service.id.test(id)) fail(`${provider} must be ${service.hint}`);
  let host: string | null = service.host;
  if (data.host !== undefined && data.host !== null) {
    if (!host) fail('google has no host');
    host = typeof data.host === 'string' ? data.host.trim().replace(/\/+$/, '') : '';
    if (!/^https:\/\/[a-z\d.-]+(:\d+)?(\/[\w./-]*)?$/i.test(host)) fail('host must be an https address such as https://stats.example.com');
  }
  return { provider, id: provider === 'google' ? id.toUpperCase() : id, host };
}
