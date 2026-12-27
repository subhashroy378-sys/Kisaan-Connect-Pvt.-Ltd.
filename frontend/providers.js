// The browser receives Firebase's public web configuration only.
// Load the SDK only when a configured sign-in method is requested.
let client;
async function load(config) {
  if (!client) {
    const base = "https://www.gstatic.com/firebasejs/11.10.0/";
    const [app, sdk] = await Promise.all([
      import(/* @vite-ignore */ base + "firebase-app.js"),
      import(/* @vite-ignore */ base + "firebase-auth.js"),
    ]);
    const auth = sdk.initializeAuth(app.initializeApp(config, "kisaan"), {
      persistence: sdk.inMemoryPersistence,
      popupRedirectResolver: sdk.browserPopupRedirectResolver,
    });
    client = {auth, sdk};
  }
  return client;
}

async function proof(client, result) {
  try {
    return await result.user.getIdToken();
  } finally {
    await client.sdk.signOut(client.auth);
  }
}

export async function googleProof(config) {
  const client = await load(config);
  const provider = new client.sdk.GoogleAuthProvider();
  provider.setCustomParameters({prompt:"select_account"});
  return proof(client, await client.sdk.signInWithPopup(client.auth, provider));
}

export async function sendPhoneCode(config, number, container) {
  const client = await load(config);
  // Invisible reCAPTCHA can retain the rendered element after clear().
  // Give each attempt a fresh child inside the React-owned container.
  if (!container?.isConnected) throw new Error("Reopen Account security and try again.");
  const mount = document.createElement("div");
  container.appendChild(mount);
  let captcha;
  try {
    captcha = new client.sdk.RecaptchaVerifier(client.auth, mount, {size:"invisible"});
    const result = await client.sdk.signInWithPhoneNumber(client.auth, "+91"+number, captcha);
    return async code => proof(client, await result.confirm(code));
  } finally {
    try {
      captcha?.clear();
    } finally {
      mount.remove();
    }
  }
}
