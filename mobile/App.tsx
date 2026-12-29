import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Linking,
  Pressable,
  StatusBar,
  Text,
  View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

import { GoogleSignin } from "@react-native-google-signin/google-signin";
import webClientId from "./webClient";
GoogleSignin.configure({ webClientId });

const home = "https://kisaan-connect-api.onrender.com/";
const trusted = (url: string) =>
  url === home.slice(0, -1) || url.startsWith(home);
const source = { uri: home };
const green = "#1a4d1a";

export default function App() {
  const web = useRef<WebView<{}>>(null);
  const paying = useRef(false);
  const signing = useRef(false);
  const [stage, setStage] = useState("");
  const back = useRef(false);
  const [failed, setFailed] = useState("");
  const [retries, count] = useState(0);
  const loaded = useRef(false);
  const delays = [5000, 15000, 30000];
  const delay =
    failed &&
    !loaded.current &&
    /^(HTTP (408|502|503|504|500)|Android -(2|6|7|8))$/.test(failed)
      ? delays[retries]
      : undefined;
  function restart() {
    back.current = false;
    loaded.current = false;
    setAttempt((n) => n + 1);
    setFailed("");
  }
  useEffect(() => {
    if (!delay) return;
    const task = setTimeout(() => {
      count((n) => n + 1);
      restart();
    }, delay);
    return () => clearTimeout(task);
  }, [delay, failed]);
  const [attempt, setAttempt] = useState(0);

  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const askExit = () => Alert.alert("Exit Kisaan Connect?", "Leave the store?", [
    { text: "Stay", style: "cancel" },
    { text: "Exit", onPress: () => BackHandler.exitApp() },
  ], { cancelable: true });

  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (pending.current || signing.current || paying.current) return true;
      if (!web.current) {
        askExit();
        return true;
      }
      pending.current = setTimeout(() => {
        pending.current = null;
        askExit();
      }, 1800);
      web.current.injectJavaScript(`
        (() => {
          if (location.origin !== 'https://kisaan-connect-api.onrender.com') return;
          const close = document.querySelector('button[aria-label="Close location"]')
            || document.querySelector('button[aria-label="Close assistant"]')
            || document.querySelector('.cart-panel.open .panel-close, .modal-overlay.open .modal-x, .hamburger.open');
          let action = 'handled';
          if (close) close.click();
          else if (document.querySelector('[aria-label="Store dashboard"]')) {
            window.dispatchEvent(new KeyboardEvent('keydown', {key:'Escape', cancelable:true}));
          } else action = 'navigate';
          window.ReactNativeWebView.postMessage(JSON.stringify({type:'kisaan-back', action}));
        })(); true;
      `);
      return true;
    });
    return () => {
      listener.remove();
      if (pending.current) clearTimeout(pending.current);
    };
  }, []);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: green }}>
        <StatusBar barStyle="light-content" />
        {stage ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{ textAlign: "center", padding: 10, color: "white" }}
          >
            {stage}
          </Text>
        ) : null}
        {failed ? (
          <View
            style={{
              flex: 1,
              justifyContent: "center",
              alignItems: "center",
              padding: 24,
              gap: 16,
            }}
          >
            <Text style={{ fontSize: 26, color: "white", fontWeight: "bold" }}>
              Kisaan Connect
            </Text>
            <Text style={{ color: "white", textAlign: "center" }}>
              {delay
                ? "Connecting to the store… Retrying in " +
                  delay / 1000 +
                  " seconds."
                : "The store couldn’t load. Check your connection and try again."}
              {"\n"}
              {failed}
            </Text>
            <Pressable
              accessibilityRole="button"
              style={{
                backgroundColor: "#f5c518",
                padding: 16,
                borderRadius: 28,
              }}
              onPress={() => {
                count(0);
                restart();
              }}
            >
              <Text style={{ color: green, fontWeight: "bold" }}>
                Try again
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(home)}
            >
              <Text style={{ color: "white", padding: 12 }}>
                Open in browser
              </Text>
            </Pressable>
          </View>
        ) : (
          <WebView<{}>
            key={attempt}
            ref={web}
            source={source}
            style={{ flex: 1 }}
            originWhitelist={["https://kisaan-connect-api.onrender.com"]}
            mixedContentMode="never"
            allowFileAccess={false}
            injectedJavaScript="if(location.origin==='https://kisaan-connect-api.onrender.com'){window.KisaanAndroidGoogle=true;window.KisaanNativePay=true;}true;"
            onMessage={async ({ nativeEvent }) => {
              if (!trusted(nativeEvent.url) || nativeEvent.data.length > 512)
                return;
              let message;
              try {
                message = JSON.parse(nativeEvent.data);
              } catch {
                return;
              }
              if (message?.type === "kisaan-payment") {
                const { id, key, order_id, amount, currency } = message;
                if (typeof id !== "string" || !/^[a-f0-9-]{36}$/i.test(id)) return;
                function respond(error: string, callback?: unknown) {
                  const payload = JSON.stringify({id, error, callback});
                  web.current?.injectJavaScript(
                    `if(location.origin === 'https://kisaan-connect-api.onrender.com'){
                       window.dispatchEvent(new CustomEvent("kisaan-payment-result",{detail:${payload}}));
                     } true;`
                  );
                }
                if (paying.current || signing.current) {
                  respond("Another action is still open.");
                  return;
                }
                if (typeof key !== "string" || !/^rzp_test_[a-zA-Z0-9]+$/.test(key) ||
                    typeof order_id !== "string" || !/^order_[a-zA-Z0-9]+$/.test(order_id) ||
                    !Number.isSafeInteger(amount) || amount < 1 || currency !== "INR") {
                  respond("Invalid test checkout details.");
                  return;
                }
                paying.current = true;
                try {
                  const sdk = require("react-native-razorpay").default;
                  const result = await sdk.open({
                    key, order_id, amount: String(amount), currency,
                    name: "Kisaan Connect", description: "Test order · No real money",
                    theme: {color: "#195d36"}, retry: {enabled: false}
                  });
                  const payment = result?.razorpay_payment_id;
                  const signature = result?.razorpay_signature;
                  if (result?.razorpay_order_id === order_id &&
                      typeof payment === "string" && /^pay_[a-zA-Z0-9]+$/.test(payment) &&
                      typeof signature === "string" && /^[a-f0-9]{64}$/i.test(signature)) {
                    respond("", {razorpay_order_id:order_id, razorpay_payment_id:payment,
                      razorpay_signature:signature});
                  } else respond("");
                } catch (err) {
                  Alert.alert("Test checkout interrupted",
                    "Check payment history before trying again.");
                  respond("");
                } finally {
                  paying.current = false;
                }
                return;
              }
              if (message?.type === "kisaan-back" && pending.current) {
                clearTimeout(pending.current);
                pending.current = null;
                if (message.action === "navigate") {
                  if (back.current) web.current?.goBack();
                  else askExit();
                }
                return;
              }
              if (
                message?.type !== "kisaan-google" ||
                typeof message.id !== "string" ||
                !/^[a-f0-9-]{36}$/i.test(message.id)
              )
                return;
              const reply = (token: string | null, error: string) => {
                const detail = JSON.stringify({ id: message.id, token, error });
                web.current?.injectJavaScript(
                  "if(location.origin==='https://kisaan-connect-api.onrender.com')window.dispatchEvent(new CustomEvent('kisaan-google',{detail:" +
                    detail +
                    "}));true;",
                );
              };
              if (signing.current)
                return reply(null, "Finish the current Google sign-in first.");
              signing.current = true;
              let timer: ReturnType<typeof setTimeout> | undefined;
              let expired = false;
              async function choose() {
                setStage("Checking Google Play services…");
                await GoogleSignin.hasPlayServices({
                  showPlayServicesUpdateDialog: true,
                });
                if (expired) return;
                if (GoogleSignin.hasPreviousSignIn())
                  await GoogleSignin.signOut();
                if (expired) return;
                setStage("Choose your Google account…");
                return GoogleSignin.signIn();
              }
              try {
                const result = await Promise.race([
                  choose(),
                  new Promise<never>((_, reject) => {
                    timer = setTimeout(() => {
                      expired = true;
                      reject(new Error("timeout"));
                    }, 60000);
                  }),
                ]);
                if (result?.type === "success")
                  reply(
                    result.data.idToken,
                    "Missing Google ID token. Check the web client ID.",
                  );
                else reply(null, "Google sign-in cancelled.");
              } catch (err) {
                const code =
                  err && typeof err === "object" && "code" in err
                    ? String(err.code)
                    : "";
                reply(
                  null,
                  expired
                    ? "Google took too long. Please retry."
                    : "Google sign-in failed. Check Play Services. " +
                        (/^[A-Z0-9_-]{1,40}$/.test(code) ? code : ""),
                );
              } finally {
                clearTimeout(timer);
                setStage("");
                signing.current = false;
              }
            }}
            onNavigationStateChange={(state) => {
              back.current = state.canGoBack;
            }}
            onLoad={() => {
              loaded.current = true;
            }}
            onError={({ nativeEvent }) =>
              setFailed("Android " + nativeEvent.code)
            }
            onHttpError={({ nativeEvent }) => {
              if (
                nativeEvent.url.split(/[?#]/)[0] === home &&
                nativeEvent.statusCode >= 400
              )
                setFailed("HTTP " + nativeEvent.statusCode);
            }}
            startInLoadingState
            renderLoading={() => (
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  backgroundColor: green,
                  justifyContent: "center",
                }}
              >
                <ActivityIndicator size="large" color="#f5c518" />
              </View>
            )}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
