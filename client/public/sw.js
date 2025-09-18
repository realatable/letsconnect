// Production-safe service worker for Let's Connect Business Card Scanner
const CACHE_NAME = 'lets-connect-v2.1.5-post-fix-debug';
const urlsToCache = [
  '/',
  '/manifest.json',
  '/icon-192.png',
  '/icon-512.png'
];

// Install event - cache essential resources
self.addEventListener('install', function(event) {
  console.log('🔧 SW v2.1.5: Installing NEW service worker - POST fix version');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(function(cache) {
        console.log('🔧 SW v2.1.5: Cache opened successfully');
        return cache.addAll(urlsToCache.filter(url => url !== '/'));
      })
      .catch(function(error) {
        console.warn('Cache installation failed (non-critical):', error);
      })
  );
  // Force the waiting service worker to become the active service worker
  self.skipWaiting();
});

// Fetch event - serve from cache when possible, network when necessary
self.addEventListener('fetch', function(event) {
  const req = event.request;
  const url = new URL(req.url);
  
  // CRITICAL: NEVER intercept non-GET methods OR any /api/* paths
  if (req.method !== 'GET' || url.pathname.startsWith('/api/')) {
    console.log(`SW v2.1.5: BYPASSING ${req.method} ${url.pathname} - NOT INTERCEPTING`);
    // Explicitly do NOT call event.respondWith - let browser handle directly
    return;
  }
  
  // Only handle static GET assets below - no API traffic whatsoever
  console.log(`SW: Handling GET request for ${url.pathname}`);

  event.respondWith(
    caches.match(event.request)
      .then(function(response) {
        // Return cached version if available
        if (response) {
          return response;
        }
        
        // Fetch from network
        return fetch(event.request).catch(function(error) {
          console.warn('Network fetch failed (non-critical):', error);
          // Return a basic offline page for navigation requests
          if (event.request.mode === 'navigate') {
            return new Response('App temporarily unavailable. Please refresh.', {
              status: 503,
              statusText: 'Service Unavailable',
              headers: {'Content-Type': 'text/plain'}
            });
          }
        });
      })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', function(event) {
  console.log('✅ SW v2.1.5: ACTIVATING - POST requests should work now');
  event.waitUntil(
    caches.keys().then(function(cacheNames) {
      return Promise.all(
        cacheNames.map(function(cacheName) {
          if (cacheName !== CACHE_NAME) {
            console.log('🗑️ SW v2.1.5: Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).catch(function(error) {
      console.warn('Cache cleanup failed (non-critical):', error);
    })
  );
  
  // Ensure the service worker takes control immediately
  return self.clients.claim();
});