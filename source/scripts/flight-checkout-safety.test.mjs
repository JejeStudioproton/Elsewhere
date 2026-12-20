import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const checkout = await readFile(new URL("../src/components/trip/TripFlightCheckout.jsx", import.meta.url), "utf8");
const order = await readFile(new URL("../../supabase/functions/createFlightOrder/index.ts", import.meta.url), "utf8");
const pricing = await readFile(new URL("../../supabase/functions/priceFlightOffer/index.ts", import.meta.url), "utf8");

test("ambiguous order responses block another submit and offer no manual unlock", () => {
  assert.match(checkout, /if \(needsStatusCheck\) \{ setError\(/);
  assert.match(checkout, /setNeedsStatusCheck\(true\)/);
  assert.doesNotMatch(checkout, /He comprobado Duffel y no existe la reserva/);
  assert.match(checkout, /no permite reintentar desde esta pantalla/);
});

test("production order creation remains disabled without explicit approvals", () => {
  assert.match(order, /DUFFEL_LIVE_BOOKING_ENABLED.*!== "true"/);
  assert.match(order, /DUFFEL_PAYMENTS_APPROVED.*!== "true"/);
});

test("order endpoint rechecks live offer and exact amount/currency before creating order", () => {
  const priceCheck = order.indexOf('String(offer.total_amount) !== expectedAmount');
  const createOrder = order.indexOf('fetch("https://api.duffel.com/air/orders"');
  assert.ok(priceCheck >= 0, "server must compare final amount and currency");
  assert.ok(createOrder > priceCheck, "price must be checked before order creation");
  assert.match(order, /offer\.live_mode !== true/);
});

test("pricing endpoint sends the tokenized card as an intended payment method", () => {
  assert.match(pricing, /intended_payment_methods: \[\{ type: "card", card_id: cardId \}\]/);
  assert.match(pricing, /total_amount/);
  assert.match(pricing, /total_currency/);
});
