# Try a Razorpay test payment

This update is for the Phase 6 MERN project. Keep your current backend/.env and .data folder. Install both frontend and backend updates together. No new npm packages are needed.

1. Stop the dev server with Ctrl+C and back up the project. Copy the extracted files into the project root and replace matching files.
2. From the root run `npm test` and `npm run build`. The tests use a temporary database and a simulated gateway. They never call Razorpay.
3. Open [Razorpay Dashboard](https://dashboard.razorpay.com/) and switch to **Test Mode**. Under Account & Settings find **API Keys** and generate a test key pair. Use automatic capture for tests. Keep the secret on your computer.
4. Put the two settings below in backend/.env. Replace both placeholders. Keep all existing settings.

```dotenv
RAZORPAY_KEY_ID=rzp_test_REPLACE
RAZORPAY_KEY_SECRET=REPLACE
```

5. Run `npm run dev` and open http://localhost:5173. A test button appears below the cash on delivery button. Missing keys, live key IDs and production mode disable the test button.
6. Choose a test product, enter delivery details and click **Test online payment**. Use the [Razorpay test payment details](https://razorpay.com/docs/payments/payments/test-card-details/) and only test data. Checkout methods depend on your Razorpay account. Never use real banking credentials for this exercise.
7. Try a failure first. Check that no order was created, your cart remains and stock is unchanged. Then try a success. In My Orders, check the captured payment reference and download the test invoice. Cancel the placed test order to restore local stock.

## What happens if you close the payment window?

Open My Orders and expand **Razorpay test history**. Use **Check payment** before trying again. If the payment was captured, this can finish placing the order. A dismissed attempt with no payment can remain pending. Check Razorpay's dashboard if the status is unclear. A failed checkout leaves your basket intact.

## How it works

The React checkout sends the reviewed items to Express. The server calculates prices from MongoDB, creates a Razorpay order in paise, and stores the checkout details. Only the public key ID goes to the browser. The backend checks the checkout signature and retrieves the gateway payment before placing an order. Recovery queries the gateway directly using the saved order ID. A saved key prevents repeated confirmation from creating a second store order.

Test payments move no real money. Captured tests create local orders and reduce local inventory. They are excluded from delivered sales. Cancelling restores stock but does not issue a gateway refund. If stock or price changes before confirmation, a captured test may show **Needs review** without a store order. Payment status is checked on return or on request. There are no background webhooks, live refunds or automatic reconciliation. Keep this feature in a local test database. Never commit .env or share either the secret or a screenshot of it.
