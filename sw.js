// Trabajador de la app instalable. Guarda la pantalla en el telefono para poder abrirla sin internet
// (modo "Ventas de campo"): primero la red y, si falla, la copia guardada. Asi lo publicado se sigue viendo de inmediato.
// Nunca se guardan las llamadas al servidor (script.google.com): son POST y llevan datos de la farmacia.
const CACHE = 'farmacia-v2';   // al cambiarlo, activate borra las copias viejas
const PROPIOS = ['./', 'index.html', 'manifest.webmanifest', 'icono-192.png', 'icono-512.png', 'icono-apple-180.png'];
const FUENTES = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(
    PROPIOS.map(a => c.add(a).catch(() => {})).concat(fetch(FUENTES, { mode: 'no-cors' }).then(r => c.put(FUENTES, r)).catch(() => {}))
  )).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(nombres => Promise.all(nombres.filter(n => n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const pedido = e.request;
  if (pedido.method !== 'GET') return;   // los POST al servidor pasan tal cual
  const url = new URL(pedido.url);
  const propio = url.origin === self.location.origin;
  const fuente = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!propio && !fuente) return;        // script.google.com y todo lo demas: sin tocar
  // Red primero y la red actualiza la copia guardada.
  const red = fetch(pedido).then(resp => {
    if (resp && (resp.ok || resp.type === 'opaque')) {
      const copia = resp.clone();
      caches.open(CACHE).then(c => c.put(pedido, copia)).catch(() => {});
    }
    return resp;
  });
  const guardada = () => caches.match(pedido, { ignoreSearch: true }).then(g =>
    g || (pedido.mode === 'navigate' ? caches.match('index.html').then(i => i || caches.match('./')) : undefined));
  if (pedido.mode === 'navigate') {
    // La pantalla: si la red no responde en 4 segundos (señal mala) se abre la copia guardada; la red sigue y deja la copia al dia.
    e.waitUntil(red.catch(() => {}));
    e.respondWith(Promise.race([red.catch(() => null), new Promise(r => setTimeout(() => r(null), 4000))])
      .then(resp => resp || guardada().then(g => g || red)));
    return;
  }
  e.respondWith(red.catch(() => guardada()));
});
