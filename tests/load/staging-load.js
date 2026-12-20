import http from 'k6/http';
import { check, sleep } from 'k6';
import { Trend } from 'k6/metrics';

/**
 * E09 / T18 staging load test (SRS.md targets):
 * - 20 concurrent browsing users (ramping up/down)
 * - 5 concurrent API/readiness checks
 * - Authenticated/mutating checkout concurrency is covered by T04/T05 DB integration tests.
 * Usage:
 *   k6 run -e BASE_URL=https://staging.example.com -e ALLOW_LOAD_TEST=1 tests/load/staging-load.js
 */
const BASE_URL = (__ENV.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(BASE_URL);
const isStaging = BASE_URL.toLowerCase().includes('staging');

if (!isLocal && !isStaging && __ENV.ALLOW_LOAD_TEST !== '1') {
  throw new Error(
    `Refusing to load test non-local/non-staging URL (${BASE_URL}) without ALLOW_LOAD_TEST=1.`,
  );
}

const homeDuration = new Trend('storefront_home_ms');
const apiProductsDuration = new Trend('api_products_ms');
const healthReadyDuration = new Trend('health_ready_ms');

export const options = {
  scenarios: {
    storefront_browse: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '20s', target: 20 },
        { duration: '90s', target: 20 },
        { duration: '20s', target: 0 },
      ],
      exec: 'browseStorefront',
    },
    api_catalogue: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '20s', target: 5 },
        { duration: '90s', target: 5 },
        { duration: '20s', target: 0 },
      ],
      exec: 'checkApiCatalogue',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    storefront_home_ms: ['p(95)<2500'],
    api_products_ms: ['p(95)<1200'],
    health_ready_ms: ['p(95)<500'],
  },
};

export function browseStorefront() {
  const homeRes = http.get(`${BASE_URL}/`);
  homeDuration.add(homeRes.timings.duration);
  check(homeRes, { 'home 200': (r) => r.status === 200 });

  const catalogueRes = http.get(`${BASE_URL}/products?collection=entry`);
  check(catalogueRes, { 'products 200': (r) => r.status === 200 });

  const shippingRes = http.get(`${BASE_URL}/policies/shipping`);
  check(shippingRes, { 'shipping policy 200': (r) => r.status === 200 });

  sleep(1);
}

export function checkApiCatalogue() {
  const healthRes = http.get(`${BASE_URL}/api/v1/health/ready`);
  healthReadyDuration.add(healthRes.timings.duration);
  check(healthRes, { 'health ready 200': (r) => r.status === 200 });

  const productsRes = http.get(`${BASE_URL}/api/v1/products?limit=12`);
  apiProductsDuration.add(productsRes.timings.duration);
  check(productsRes, { 'api products 200': (r) => r.status === 200 });

  sleep(1);
}
