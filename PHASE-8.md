# Kisaan Connect | Farmer earnings and settlements

## Upgrade from Phase 7

Stop the local server, back up the project and merge the extracted backend and frontend folders into the existing project. Keep backend/.env and backend/.data. From the project root run `npm test`, `npm run build`, then `npm run dev`. No dependency change or data migration is needed.

## Walk through a sale

1. In Admin dashboard → Settlements, check the current commission. It starts at 10%. Save a different rate only when you want it applied to new checkouts across all farms.
2. As a customer, order a product listed by an approved farmer. A store product with a farmer name typed into it has no seller account and generates no farmer balance.
3. For a simulated transaction use Razorpay Test Mode. In the settlements screen select Razorpay test. Cash on delivery has its own view.
4. Before delivery the amount is an estimate. Cancelled orders earn nothing. Mark the order Delivered in the admin Orders tab to make it eligible.
5. For a single ₹75 farm subtotal at 10%, the commission is ₹7.50 and pending payout is ₹67.50. In a multi-farm basket, each farmer has a separate subtotal. Rounding is once per farmer per order to the nearest paise.
6. In the Razorpay test view, choose Record payout, enter a fictional reference such as DEMO-001, and confirm. In Farmer dashboard → Earnings select Razorpay test and refresh. The amount should now appear under Settled. References are visible to the farmer. Never enter banking details or private information.
7. Try Record refund for that farmer's whole subtotal. After a payout this creates a recovery due for the net share. Record recovery clears it. Before payout a full refund simply removes the pending balance. The order remains delivered and inventory is unchanged. The dashboard overview reports gross delivered sales. The settlements report shows farmer totals after refunds.

## Limits and records

This is bookkeeping only. No bank transfers, Razorpay Route payouts, gateway refunds or automated cash collection occur. Only record real COD transactions after verifying them externally. Records are permanent in this interface. History filters narrow the list only. Farmer and payment filters also change totals.

Older orders without a rate show Legacy and do not affect balances. The original commission is saved when checkout begins, including on a Razorpay payment draft. No retrospective fee is charged. Only a full refund per farmer per order is supported. Taxes, gateway fees, delivery costs and partial returns are outside the calculation.

## Code guide

- backend/settlements.js calculates farmer shares and validates admin records. Rates are basis points, so 1000 means 10%.
- backend/server.js stores the rate with the order and protects the admin routes.
- backend/farms.js returns only the signed-in farmer's shares.
- frontend/Settlements.jsx powers both dashboard views.
- backend/integration.test.js covers multi-farm orders, permissions, rate changes, test payments, refunds and settlement state transitions.
