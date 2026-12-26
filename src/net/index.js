import config from '../firebase-config.js';
export async function openTransport() {
  if (new URLSearchParams(location.search).get('net') === 'local') return (await import('./hub.js')).browserTabs();
  return (await import('./firebase.js')).open(config);
}
