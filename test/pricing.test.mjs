// LOCAL TEST ONLY: node --test test/*.mjs  (no network)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  formatUsdFromCents,
  planPriceCents,
  publicPricing,
  paymentProvider,
} from '../worker/script-api.js';

const worker = (await import('../worker/script-api.js')).default;

function pricing(env, method = 'GET') {
  return worker.fetch(
    new Request('https://x.test/api/pricing', { method }),
    env || {},
    { waitUntil() {} }
  );
}

const LS = { monthly: 499, yearly: 4999, lifetime: 12900 };
const STRIPE = { monthly: 399, yearly: 2900, lifetime: 5900 };

test('formatUsdFromCents keeps cents only when needed', () => {
  assert.equal(formatUsdFromCents(499), '$4.99');
  assert.equal(formatUsdFromCents(4999), '$49.99');
  assert.equal(formatUsdFromCents(12900), '$129');
  assert.equal(formatUsdFromCents(399), '$3.99');
  assert.equal(formatUsdFromCents(2900), '$29');
  assert.equal(formatUsdFromCents(5900), '$59');
});

test('provider=lemonsqueezy yields LS prices', async () => {
  const env = { PAYMENT_PROVIDER: 'lemonsqueezy' };
  assert.equal(paymentProvider(env), 'lemonsqueezy');
  assert.equal(planPriceCents(env, 'monthly'), LS.monthly);
  const r = await pricing(env);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.provider, 'lemonsqueezy');
  assert.equal(body.currency, 'usd');
  assert.equal(body.prices.monthly.cents, 499);
  assert.equal(body.prices.monthly.usd, '$4.99');
  assert.equal(body.prices.monthly.perMo, '$4.99/mo');
  assert.equal(body.prices.monthly.perMonth, '$4.99/month');
  assert.equal(body.prices.monthly.button, 'Continue - $4.99/mo');
  assert.equal(body.prices.yearly.cents, 4999);
  assert.equal(body.prices.yearly.usd, '$49.99');
  assert.equal(body.prices.yearly.perYr, '$49.99/yr');
  assert.equal(body.prices.yearly.perYear, '$49.99/year');
  assert.equal(body.prices.lifetime.cents, 12900);
  assert.equal(body.prices.lifetime.usd, '$129');
  assert.equal(body.prices.lifetime.oneTime, '$129 one-time');
  assert.equal(body.prices.lifetime.button, 'Continue - $129 once');
});

test('provider=stripe yields Stripe prices', async () => {
  const env = { PAYMENT_PROVIDER: 'stripe' };
  assert.equal(paymentProvider(env), 'stripe');
  assert.equal(planPriceCents(env, 'monthly'), STRIPE.monthly);
  assert.equal(planPriceCents(env, 'yearly'), STRIPE.yearly);
  assert.equal(planPriceCents(env, 'lifetime'), STRIPE.lifetime);
  const r = await pricing(env);
  assert.equal(r.status, 200);
  const body = await r.json();
  assert.equal(body.provider, 'stripe');
  assert.equal(body.prices.monthly.cents, 399);
  assert.equal(body.prices.monthly.usd, '$3.99');
  assert.equal(body.prices.monthly.perMonth, '$3.99/month');
  assert.equal(body.prices.yearly.cents, 2900);
  assert.equal(body.prices.yearly.usd, '$29');
  assert.equal(body.prices.yearly.perYear, '$29/year');
  assert.equal(body.prices.lifetime.cents, 5900);
  assert.equal(body.prices.lifetime.usd, '$59');
  assert.equal(body.prices.lifetime.oneTime, '$59 one-time');
  // Display cents match the STRIPE_PRICE_AMOUNT_* catalog defaults.
  assert.deepEqual(
    [body.prices.monthly.cents, body.prices.yearly.cents, body.prices.lifetime.cents],
    [399, 2900, 5900]
  );
});

test('Stripe display prices follow STRIPE_PRICE_AMOUNT_* when set', async () => {
  const env = {
    PAYMENT_PROVIDER: 'stripe',
    STRIPE_PRICE_AMOUNT_MONTHLY: '399',
    STRIPE_PRICE_AMOUNT_YEARLY: '2900',
    STRIPE_PRICE_AMOUNT_LIFETIME: '5900',
  };
  const body = publicPricing(env);
  assert.equal(body.prices.monthly.cents, 399);
  assert.equal(body.prices.yearly.usd, '$29');
  assert.equal(body.prices.lifetime.usd, '$59');
  const overridden = publicPricing({
    PAYMENT_PROVIDER: 'stripe',
    STRIPE_PRICE_AMOUNT_MONTHLY: '450',
  });
  assert.equal(overridden.prices.monthly.cents, 450);
  assert.equal(overridden.prices.monthly.usd, '$4.50');
  assert.equal(overridden.prices.yearly.cents, 2900);
});

test('fallback yields LS prices', async () => {
  for (const env of [{}, { PAYMENT_PROVIDER: '' }, { PAYMENT_PROVIDER: 'other' }, { PAYMENT_PROVIDER: 'LemonSqueezy' }]) {
    const r = await pricing(env);
    assert.equal(r.status, 200);
    const body = await r.json();
    assert.equal(body.provider, 'lemonsqueezy');
    assert.equal(body.prices.monthly.cents, 499);
    assert.equal(body.prices.yearly.cents, 4999);
    assert.equal(body.prices.lifetime.cents, 12900);
  }
  const post = await pricing({}, 'POST');
  assert.equal(post.status, 405);

  // Static pages keep Lemon Squeezy amounts as the no-JS / fetch-failure fallback.
  for (const f of ['index.html', 'terms.html', 'refund.html']) {
    const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.match(s, /\$4\.99/, f);
    assert.match(s, /\$49\.99/, f);
    assert.match(s, /\$129/, f);
    assert.doesNotMatch(s, /\$3\.99/, f);
  }
  const index = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(index, /Continue - \$4\.99\/mo/);
  assert.doesNotMatch(index, /\$29\/yr/);
  assert.doesNotMatch(index, />\$59</);
});

test('DRAFT banners on legal pages are still present', () => {
  for (const f of ['terms.html', 'refund.html', 'privacy.html']) {
    const s = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.match(s, /DRAFT for Tyler review/);
  }
});
