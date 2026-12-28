# Delivery location and India time

Stop the server with Ctrl+C and back up kisaan-mern. Merge the extracted frontend and backend folders into the existing project, replacing matching files. Keep backend/.env and backend/.data. No new keys or npm packages are needed.

From the project root in PowerShell run each command separately.

```
npm test
npm run build
npm run dev
```

Open http://localhost:5173 in Edge. Use HTTPS on a deployed website. Choose location, then Detect my location and allow browser access. If blocked, check Edge site permissions and Windows Location settings. Desktop estimates can be inaccurate. Tap the map to adjust the pin. Find area near pin is optional. Confirm your location.

At checkout attach the selected pin or choose a new one there. Complete and check your full postal address. Manual address entry still works without GPS. The clock uses your device clock and displays India time.

Live updates stop when you close or confirm the picker. Reloading clears the current selection. Attached coordinates are stored with orders or payment drafts and can be viewed by the buyer and store admin on orders. Map tiles reveal the viewed area to OpenStreetMap. Area lookup sends rounded coordinates to Nominatim. Review the public tile and Nominatim usage policies before deploying at scale.

- https://operations.osmfoundation.org/policies/tiles/
- https://operations.osmfoundation.org/policies/nominatim/
