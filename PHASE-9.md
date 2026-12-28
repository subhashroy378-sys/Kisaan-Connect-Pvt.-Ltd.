# Move a development copy to MongoDB Atlas

This is a staging copy. Your existing database contains test payments and example settlement entries. Keep it separate from a future production database. No website is published by these steps.

## 1. Back up Windows data first

Stop the VS Code server with Ctrl+C. Close any other running copy. Keep the original backend/.data and backend/.env. Copy backend/atlas.mjs into your current backend folder. No npm install is required on a working Phase 8 project.

In PowerShell from the kisaan-mern project run:

    node .\backend\atlas.mjs backup

Check the printed counts against your accounts, products and orders. Save the backup ID. A verified backup appears under your Windows user folder in KisaanBackups. Keep the folder private on encrypted storage. It contains personal data and password hashes in unencrypted BSON. Never share it, upload it to GitHub or send it to chat. Sessions, reset codes, verification codes and the session key are excluded. The command runs MongoDB on a temporary copy of backend/.data. Allow disk space for the copy and backup. If the app is already using MONGODB_URI, stop and check the existing database first. Do not remove that setting to force an export.

## 2. Create a staging cluster

Sign in at https://cloud.mongodb.com/ and use a dedicated project such as Kisaan Connect Dev. Select Free if offered and a nearby region such as Mumbai if available. Review the cost before creating anything. A paid cluster is unnecessary for this walkthrough. Create a database user with readWrite on kisaan_staging only. Use a unique generated password. Allow just your current public IP in Network Access. Do not allow connections from everywhere.

In Connect → Drivers choose Node.js. Copy the SRV connection string directly into backend/.env under a new variable. Replace the placeholders privately. Percent-encode special characters in the username and password. Keep the hostname and connection options from Atlas, with kisaan_staging after the slash before the question mark.

    ATLAS_MIGRATION_URI=mongodb+srv://USER:PASSWORD@HOST.mongodb.net/kisaan_staging?retryWrites=true&w=majority

Do not create any collections manually. Keep MONGODB_URI unchanged. Never paste the connection string into chat, terminal commands or GitHub.

## 3. Check and copy

Keep the local app stopped to avoid new changes. If you used it after backing up, run backup again and use the latest ID. Run these separately:

    node .\backend\atlas.mjs check
    node .\backend\atlas.mjs copy YOUR_BACKUP_ID

Replace YOUR_BACKUP_ID with the printed ID. Check must show zero collections before copying. This is a one-time import into an empty staging database. It verifies each inserted document and collection count. It does not sync later edits or recreate custom indexes. The application initializes its Mongoose indexes at startup. A failed copy may leave partial collections. Do not switch to a partial database or delete anything. Keep the local copy and investigate first.

## 4. Switch and verify

Only after the copy is verified, rename ATLAS_MIGRATION_URI to MONGODB_URI in backend/.env. Keep SEED_DEMO=false and remove any one-time PROMOTE_USER_ID setting. Keep all your other settings private. Run npm run dev. Sign in again and check products, photos, orders, farmer approval and settlements. Your website still runs locally. To return to the original local data, stop the server, rename MONGODB_URI back to ATLAS_MIGRATION_URI and restart. Changes made on Atlas will remain there.
