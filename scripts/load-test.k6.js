import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '20s', target: 15 },
    { duration: '40s', target: 35 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<600'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  const home = http.get(`${BASE_URL}/api/home`);
  check(home, { 'home API 200': (r) => r.status === 200 });

  const products = http.get(`${BASE_URL}/api/products?sort=popular`);
  check(products, { 'products 200': (r) => r.status === 200 });

  const suggest = http.get(`${BASE_URL}/api/search/suggest?q=mango`);
  check(suggest, { 'search suggest 200': (r) => r.status === 200 });

  sleep(1);
}
