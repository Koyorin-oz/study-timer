// visits.js — anonymous visit statistics with GoatCounter (https://www.goatcounter.com).
// No cookies, no IP addresses or personal data stored, so no consent banner is needed.
// Only page views are sent (which page, browser, screen size, country from the IP,
// which GoatCounter discards). Nothing from your tasks, subjects or sessions.
//
// The dashboard lives at https://<GOATCOUNTER_CODE>.goatcounter.com. Set the code to ""
// to turn counting off.

export const GOATCOUNTER_CODE = "focus-studio-koyorin";
// Only the published site counts, so local development and tests don't skew the numbers.
const LIVE_HOSTS = ["koyorin-oz.github.io"];

let loading = null;
let first = true;
let last = "";

function load() {
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://gc.zgo.at/count.js";
    s.dataset.goatcounter = `https://${GOATCOUNTER_CODE}.goatcounter.com/count`;
    // Page views are sent by trackView below, because the app routes with #hashes.
    s.dataset.goatcounterSettings = JSON.stringify({ no_onload: true, no_events: true });
    s.onload = () => (window.goatcounter?.count ? resolve(window.goatcounter) : reject(new Error("blocked")));
    s.onerror = reject;
    document.head.appendChild(s);
  });
  return loading;
}

/** Count a view of one app page (route id like "planner"). Repeats of the same page are skipped. */
export function trackView(route, title) {
  if (!GOATCOUNTER_CODE || !LIVE_HOSTS.includes(location.hostname) || route === last) return;
  last = route;
  const path = `${location.pathname}#${route}`;
  // Only the first view keeps the real referrer; later ones are in-app navigation.
  const referrer = first ? undefined : "";
  first = false;
  load()
    .then((gc) => gc.count({ path, title: title ? `${title} – Focus Studio` : "Focus Studio", ...(referrer === undefined ? {} : { referrer }) }))
    .catch(() => { /* blocked by an ad blocker or offline: counting is optional */ });
}
