const fs = require("node:fs");
const cfg = require("./google-services.json");
const { expo } = require("./app.json");
const pkg = "com.kisaanconnect.app";
const client = cfg.client.find(
  (c) => c.client_info.android_client_info?.package_name === pkg,
);
const sha = "7ad5150482a5411a042f5bd0785646a173be5ebb";
if (
  !client ||
  expo.android.package !== pkg ||
  cfg.project_info.project_id !== "kisaan-connect-e8904"
)
  throw Error("Check Firebase project and Android package");
const ids = client.oauth_client || [];
if (
  !ids.some(
    (c) =>
      c.client_type === 1 &&
      c.android_info?.package_name === pkg &&
      c.android_info.certificate_hash?.replaceAll(":", "").toLowerCase() ===
        sha,
  )
)
  throw Error(
    "Preview SHA-1 missing. Add it in Firebase and download google-services.json again.",
  );
const web = ids.find((c) => c.client_type === 3)?.client_id;
if (!web?.endsWith(".apps.googleusercontent.com"))
  throw Error(
    "Web OAuth client missing. Check Google provider in Firebase and download the Android JSON again.",
  );
if (
  !expo.plugins.some(
    (p) =>
      (Array.isArray(p) ? p[0] : p) ===
      "@react-native-google-signin/google-signin",
  )
)
  throw Error("Missing Expo Google plugin");
expo.android.googleServicesFile = "./google-services.json";
fs.writeFileSync("app.json", JSON.stringify({ expo }, null, 2) + "\n");
fs.writeFileSync(
  "webClient.ts",
  "export default " + JSON.stringify(web) + ";\n",
);
console.log(
  "Android package, preview SHA-1 and web client found. Expo config updated.",
);
