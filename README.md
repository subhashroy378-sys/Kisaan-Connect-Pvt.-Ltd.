# Kisaan Connect

[Live store](https://kisaan-connect-api.onrender.com/) · [Hosting, credentials and updates](HOSTING.md)

Render deploys the MERN app from `feature/mern`. GitHub Pages publishes only the redirect in `pages/` from `main`. The root HTML and CSS remain an archived prototype.

## Run locally

Use Node 24 and npm. From the project root on the feature/mern branch run

```sh
npm ci
npm run dev
```

Open http://localhost:5173. Vite forwards /api requests to Express on 127.0.0.1:5000. To start them separately use `npm run dev -w backend` and `npm run dev -w frontend` in separate terminals.

The first run downloads MongoDB 8.0.12 on supported platforms. WiredTiger persists data in backend/.data. Alternatively, copy backend/.env.example to backend/.env and set MONGODB_URI to your own MongoDB database, e.g. mongodb://127.0.0.1:27017/kisaan. Keep secrets outside Git. Set SESSION_SECRET to a long random value to keep sessions valid across restarts. Without it, development creates a private key in backend/.data/session-key. Keep this file private. Production requires SESSION_SECRET.

- A fresh database starts empty. For practice only, set SEED_DEMO=true in backend/.env before starting with a separate development database. It populates empty product, farmer and review collections from the original site. Disabling the flag leaves those records in place. Switch databases for real use.
- To manage the store, register your own account and copy the Account ID from your account dialog. Set PROMOTE_USER_ID in backend/.env to this exact ID, restart the backend once, remove the setting and sign in again. The admin role persists. Add products, review orders, update delivery status and resolve enquiries from the admin dashboard.
- Check the setup with `npm test` and `npm run build`. The integration test runs an isolated MongoDB and API on port 15085. It checks account separation, cart pricing, persistence across a restart, order updates and login. Set MONGOMS_SYSTEM_BINARY to an installed mongod executable to skip the binary download.

## Trace one purchase

1. frontend/Store.jsx renders navigation and page sections. Catalog.jsx filters the API data and sends a product ID to the cart handler in main.jsx.
2. Guests store their cart and saved products in this browser. Signing in merges them with the account basket in MongoDB.
3. backend/server.js checks the session and loads product prices from MongoDB before accepting a cash-on-delivery order. Orders retain their purchase-time prices. No card details or online payments are collected.
4. Open My Orders and refresh the status after an admin update. Contact messages go to the admin dashboard without sending email.

## Before deployment

The GitHub Pages workflow is unchanged. It cannot host Express. Use a Node host and a same-origin HTTPS reverse proxy serving frontend/dist and forwarding /api to the backend on loopback. The production configuration assumes one trusted proxy and requires NODE_ENV=production, MONGODB_URI and SESSION_SECRET. Use a new database without demo records.

This is a development build. Stock is deducted per item at checkout with rollback on ordinary errors. Multi-item orders are not crash-atomic on standalone MongoDB. There is no shipping integration or payment gateway. Email, Google and SMS features require separate configuration. Product reviews require a delivered purchase. Verify business details, imagery, marketing claims and contact links before going live. Test real devices and review authentication, backups and order concurrency before taking customer orders.

## Store management

Open your account and choose Admin dashboard. The overview totals delivered orders only, including any test orders you marked delivered. This is order value, not verified payments. Refresh to read recent changes. The sidebar becomes a compact menu on phones.

Under Products, edit an existing listing and enter the current quantity available to sell. Older items stay untracked and can still be ordered until you do this. One stock unit is one sale unit, for example a 250 g pack. New products require an integer stock count. Five or fewer triggers the stock watch. Zero disables purchases. Cart additions do not reserve inventory. Checkout deducts stock, cancellation restores tracked items once, and delivered or cancelled orders are final.

Deleting a product archives it, clears it from saved baskets, and keeps the historical prices and quantities on orders. A stale edit is rejected if the item changed after you opened it.

To upgrade the previous MERN download, stop the app before copying files. Back up the entire project including backend/.data and backend/.env. Merge the update archive into the same folder as package.json. Do not replace the backend directory itself. Run `npm ci` in the project root to install the photo processing dependency. Restart with npm run dev.

## Farmer workflow

1. Create a separate account in a private window or use an existing customer login. Open your account and choose **Register as farmer**. The farm address is private to the applicant and admins. The farm name, grower name, area and crops are public after approval.
2. In the admin window open **Admin dashboard → Farmers**. Approve or reject the application. A rejected applicant can apply again.
3. In the applicant window choose **Farm pending · Check status**, then **Farmer dashboard → Products → Add product**. The same login can still buy items.
4. Choose a JPEG, PNG or WebP up to 5 MB and 32 megapixels, or supply an HTTPS URL. The server resizes uploads to at most 1200 pixels per side and stores a WebP image with the product in MongoDB. Allow 8 MB JSON requests at your reverse proxy.
5. Customers can shop by farm or combine items in one cart. Only new farmer-owned listings are linked to a seller account. A matching name on an older admin listing does not transfer ownership.
6. Admins manage delivery status for the whole order. Farmers see only their lines, quantities and totals. Earnings show the gross value of delivered items, without fees or payout processing. Use Refresh to see recent changes.

For a local check, run `npm test`. It starts an isolated database and exercises approval, photo storage, ownership boundaries and two-farmer checkout.

## Customer features

Open your account to edit your name, optional mobile number and up to 12 delivery addresses. The first saved address is preselected at checkout. Choose another address for a one-off delivery. Select My wishlist to manage saved products. Click a product photo or name to see its description, farm and reviews.

My Orders shows the current delivery stage and offers a PDF invoice for non-cancelled orders. The PDF is an image-based order record, not a GST invoice or proof of payment. Older orders may lack the customer name and prior status timestamps. Order updates shows recorded changes, with the latest known status for older purchases. The visible app checks for updates every 30 seconds. No email or SMS is sent.

A buyer can cancel an entire order only while it is Placed. Tracked quantities return to stock. After delivery each product can be reviewed once per buyer. The first name and review are public.

To upgrade from the farmer management version, stop both servers and back up your project, including backend/.env and backend/.data. Merge frontend and backend into the existing project. Keep the original database and settings. No dependency changes are required for this update. Run npm test and npm run build before starting npm run dev.

## Account security

Use Node 24. After upgrading, run npm test and npm run build from the project root, then npm run dev. The login dialog supports password visibility and confirmation. Open your account and choose Account security to change a password. Existing accounts keep their roles and orders. Password changes rotate the active session and invalidate older sessions. Resetting a password requires signing in again. Cookies last up to seven days. You may need to sign in once after the upgrade.

### Email verification and password recovery

In Resend, verify your sending domain and create a sending API key. In backend/.env set RESEND_API_KEY and MAIL_FROM (an address on that domain). Restart the API and reload the storefront. Account security now offers Verify email. Login offers Forgot password. Codes are valid for 15 minutes and are replaced when a new one is requested. Only their hashes are stored. A reset response does not indicate whether the address is registered. Check Resend delivery logs if a message is missing. Verification is optional for existing password accounts.

### Google login and mobile verification

1. Register a web app in Firebase. Enable Google and/or Phone in Authentication → Sign-in method. Add localhost and your production hostname to Authorized domains. Configure SMS region settings for India and use Firebase test numbers first. Real SMS may require billing and incur charges.
2. Install the optional server dependency from the project root using `npm install -w backend firebase-admin`. Retain the updated manifests and lockfile when deploying. Core email/password login does not need this package.
3. Set FIREBASE_WEB_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_PROJECT_ID and FIREBASE_APP_ID in backend/.env from the web app settings. Use Google Application Default Credentials for that project. On a development PC, GOOGLE_APPLICATION_CREDENTIALS can point to an absolute path such as C:/private/kisaan-service-account.json outside the project. Keep private credentials out of Git, chat and frontend files. Prefer a managed service identity in production.
4. Set ENABLE_GOOGLE=true and/or ENABLE_PHONE=true. Restart the API and refresh the page. /api/security/options returns only feature switches and public web settings. The browser loads Firebase from www.gstatic.com on demand.
5. Existing users sign in with their password first and use Account security → Connect Google with the same verified email. A new Google email creates a customer account. Google sign-in does not grant farmer or admin rights. To add a password to a Google-only account, use the configured email reset flow.
6. Phone verification is for signed-in users with Indian mobile numbers. It updates the profile phone after Firebase confirms the SMS code. It is not phone-only login or two-factor authentication. Delivery numbers are separate.

### Checks before rollout

Use separate browser sessions to verify password changes sign other sessions out. Restart the local server and confirm a valid login persists. Test email delivery, code expiration, Google consent and SMS with your own configured test project before enabling them for customers. Keep HTTPS and the trusted proxy configuration in production. No provider secrets are included.
