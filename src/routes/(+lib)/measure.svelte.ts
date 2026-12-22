import { dev } from '$app/environment';
import { base } from '$app/paths';
import type { Analytics } from '../../core/analytics';

// The visitor statistics of the collection's owner. Plausible and Umami set no cookies and start at once; Google
// Analytics is not even downloaded until the reader accepts it. Nothing is sent from a local preview.

type Tracked = Window & {
  dataLayer?: unknown[];
  gtag?: (...values: unknown[]) => void;
  plausible?: { (...values: unknown[]): void; q?: unknown[]; o?: unknown; init?: (options?: unknown) => void };
  umami?: { track: (properties: (own: Record<string, unknown>) => Record<string, unknown>) => void };
} & Record<`ga-disable-${string}`, boolean>;

const key = `portal:analytics:${base}`;
/** The reader is asked again after a year. */
const year = 365 * 24 * 60 * 60 * 1000;
/** The reader's answer for this account (null: not asked yet), and whether the question is on the screen. */
export const consent = $state<{ accepted: boolean | null; asking: boolean }>({ accepted: null, asking: false });

const local = () => dev || /^(localhost|127(\.\d+){3}|\[::1\]|.+\.localhost)$/.test(location.hostname);
let started = false;
let lastPath: string | null = null;

/** Called for every page shown: starts the service when it may run, and reports the page where the service does not itself. */
export function measure(analytics: Analytics) {
  if (analytics.provider === 'google') {
    if (consent.accepted === null) recall(analytics);
    if (consent.accepted) start(analytics);
    return;
  }
  start(analytics);
  if (analytics.provider === 'umami') reportToUmami();
}

/** Reads the saved answer (`yes G-… <time>`); one for another account or older than a year does not count. */
function recall(analytics: Analytics) {
  let saved: string[] = [];
  try { saved = (localStorage.getItem(key) ?? '').split(' '); } catch { /* asked again on the next visit */ }
  const valid = saved[1] === analytics.id && Date.now() - Number(saved[2]) < year;
  consent.accepted = valid ? saved[0] === 'yes' : null;
  consent.asking = !valid;
}

/** The reader answered in another tab of the site. */
export function follow(analytics: Analytics, event: StorageEvent) {
  if (analytics.provider !== 'google' || (event.key !== key && event.key !== null)) return;
  recall(analytics);
  apply(analytics);
}

export function answer(analytics: Analytics, accepted: boolean) {
  consent.accepted = accepted;
  consent.asking = false;
  try { localStorage.setItem(key, `${accepted ? 'yes' : 'no'} ${analytics.id} ${Date.now()}`); } catch { /* it holds until the page is left */ }
  apply(analytics);
}

function apply(analytics: Analytics) {
  // Google's own switch: a tag that is already running stops sending
  (window as unknown as Tracked)[`ga-disable-${analytics.id}`] = !consent.accepted;
  if (consent.accepted) start(analytics);
  else for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0];
    if (name === '_ga' || name === `_ga_${analytics.id.slice(2)}`) document.cookie = `${name}=; path=${base || '/'}; max-age=0`;
  }
}

function start({ provider, id, host }: Analytics) {
  if (started || local()) return;
  started = true;
  const w = window as unknown as Tracked;
  if (provider === 'google') {
    w.dataLayer = w.dataLayer || [];
    // gtag.js reads the `arguments` object itself, not an array
    w.gtag = function () { w.dataLayer!.push(arguments); };
    w.gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    w.gtag('js', new Date());
    // the cookies belong to this site alone, not to its neighbours on the same address. The first page is reported here,
    // the later ones by the account's "Page changes based on browser history events" (on by default)
    w.gtag('config', id, { cookie_domain: 'none', cookie_path: base || '/', cookie_expires: year / 1000, allow_google_signals: false, allow_ad_personalization_signals: false });
    load(`https://www.googletagmanager.com/gtag/js?id=${id}`);
  } else if (provider === 'plausible') {
    // both scripts report the page and every later change of its path
    if (!id.startsWith('pa-') || id.includes('.')) { load(`${host}/js/script.js`, { 'data-domain': id }); return; }
    const plausible: NonNullable<Tracked['plausible']> = w.plausible ?? function () { (plausible.q = plausible.q || []).push(arguments); };
    w.plausible = plausible;
    plausible.init = plausible.init || (options => { plausible.o = options || {}; });
    plausible.init();
    load(`${host}/js/${id}.js`);
  } else {
    // its own page views would also count every filter and heading in the address
    load(`${host}/script.js`, { 'data-website-id': id, 'data-auto-track': 'false' }).addEventListener('load', reportToUmami);
  }
}

function load(src: string, attributes: Record<string, string> = {}) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  for (const [name, value] of Object.entries(attributes)) script.setAttribute(name, value);
  document.head.append(script);
  return script;
}

function reportToUmami() {
  const { umami } = window as unknown as Tracked;
  if (!umami || location.pathname === lastPath) return;
  const referrer = lastPath ?? document.referrer;
  lastPath = location.pathname;
  umami.track(own => ({ ...own, url: location.pathname + location.search, title: document.title, referrer }));
}
