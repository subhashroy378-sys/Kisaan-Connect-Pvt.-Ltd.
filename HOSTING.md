# Kisaan Connect owner guide

## Where the store runs

- [Public store](https://kisaan-connect-api.onrender.com/) runs independently of your PC. A free Render instance can take a minute to wake up.
- [GitHub repository](https://github.com/subhashroy378-sys/Kisaan-Connect-Pvt.-Ltd.) stores code and version history. Render watches `feature/mern`. Keep `main` in sync after verification. [GitHub Pages](https://subhashroy378-sys.github.io/Kisaan-Connect-Pvt.-Ltd./) redirects visitors using the pages folder on main. Leave the archived root index.html alone.
- [Render](https://dashboard.render.com/) → kisaan-connect-api → Settings. Node web service, Singapore, repository root, build `npm ci`, start `node backend/server.js`. The postinstall script builds React with Vite. Express serves frontend/dist and the API together. Render supplies PORT.
- [MongoDB Atlas](https://cloud.mongodb.com/) → Cluster0 → Browse Collections. Mongoose stores accounts, inventory, orders and enquiries. Confirm the database name in the deployed MONGODB_URI privately before any migration. Use Admin dashboard for routine stock, price and enquiry changes. These require no deployment.

## Keep credentials safe

Create a Kisaan Connect vault in Bitwarden or 1Password. Use separate entries for GitHub, Render, Atlas, Firebase/Google, Resend, Razorpay and your domain registrar. Record account email, dashboard URL, recovery method and key rotation date. Enable MFA and store recovery codes in an encrypted offline backup. Never send secrets in screenshots, chats or support tickets.

Use Render → Environment for runtime values. Keep server secrets out of Git, browser code and VITE_ variables. Use backend/.env only for local development with separate test credentials. Never put production credentials in a shared ZIP. Git ignore rules cannot protect already committed files.

| Setting | Where to manage it |
|---|---|
| NODE_ENV=production, SEED_DEMO=false | Render. Leave PROMOTE_USER_ID unset after initial setup |
| MONGODB_URI | Atlas database user with access only to the intended database. Allow Render outbound IP ranges in Atlas Network Access |
| SESSION_SECRET | Generate a long random value in Render. Replacing it signs users out |
| ENABLE_GOOGLE, ENABLE_PHONE, FIREBASE_PROJECT_ID, FIREBASE_WEB_API_KEY, FIREBASE_AUTH_DOMAIN, FIREBASE_APP_ID | [Firebase](https://console.firebase.google.com/) Authentication and web app configuration. Restrict web keys appropriately. Keep private service account keys out of client code |
| RESEND_API_KEY, MAIL_FROM | [Resend](https://resend.com/). Verify a sending domain for general email. Alerts require exactly one verified admin. Read messages in Admin dashboard → Enquiries |
| RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET | [Razorpay](https://dashboard.razorpay.com/) test keys only. Hosted checkout simulates payments without creating store orders. Live payments require code changes, verification and merchant activation |

If any secret was shown publicly or in chat, replace it at the provider, update Render and any local copies, redeploy and verify. For Atlas, create a replacement database user first, switch the URI, verify access, then revoke the old user.

## Update from Windows

In VS Code PowerShell, open the project folder. Run these commands separately. If Git reports local changes, save them on a separate branch before switching. If the folder is not a Git checkout, clone into a new folder instead of overwriting it.

```powershell
git status
git fetch origin
git switch feature/mern
git pull --ff-only origin feature/mern
npm ci
npm run dev
```

For a fresh checkout use `git clone --branch feature/mern https://github.com/subhashroy378-sys/Kisaan-Connect-Pvt.-Ltd.git kisaan-current` then `Set-Location kisaan-current`. Use Node 24 and npm. Test at http://localhost:5173 with a development database. Stop with Ctrl+C.

Edit frontend for appearance or backend for API behaviour. Run npm test and npm run build. Stage only intended files in VS Code, inspect the staged changes for secrets, then commit and push.

```powershell
git diff --cached --stat
git commit -m "Describe your change"
git push origin feature/mern
```

Check Render → Events and Logs for the new commit and Live status. Check products, sign-in, cart and enquiries. Then run `git push origin feature/mern:main` to sync main. If rejected, review the branches before merging. Avoid force pushes. Check GitHub Actions for Pages. For a broken release use Render rollback and revert the faulty code in Git. A code rollback leaves database changes in place.

## Backups and moving hosts

Before major upgrades, verify Atlas backup coverage. If unavailable, make encrypted MongoDB dumps outside the repository. Test a restore into a separate database and verify counts. A Git clone and the earlier local migration backup do not capture subsequent cloud orders. Keep two independent encrypted copies and restrict access.

For a new host, deploy the same Node app and settings, allow the new outbound IPs in Atlas, configure HTTPS and add the new hostname to Firebase Authentication → Authorized domains. Update the Pages redirect, domain DNS and any payment callbacks. Test first, then switch traffic and retire old credentials and IP entries. Keep the previous service available until the replacement works.
