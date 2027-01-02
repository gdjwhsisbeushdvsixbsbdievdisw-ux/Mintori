import { getApp, getApps, initializeApp } from "firebase/app";
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from "firebase/auth";
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc
} from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
var OperationType = /* @__PURE__ */ ((OperationType2) => {
  OperationType2["CREATE"] = "create";
  OperationType2["UPDATE"] = "update";
  OperationType2["DELETE"] = "delete";
  OperationType2["LIST"] = "list";
  OperationType2["GET"] = "get";
  OperationType2["WRITE"] = "write";
  return OperationType2;
})(OperationType || {});
function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map((provider) => ({
        providerId: provider.providerId,
        email: provider.email
      })) || []
    },
    operationType,
    path
  };
  console.error("Firestore Error:", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
async function testConnection() {
  if (typeof window === "undefined") return;
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
function buildSafeHandle(email, uid) {
  const base = (email.split("@")[0] || "mintori").toLowerCase().replace(/[^a-z0-9._]/g, "").slice(0, 42);
  return `@${base || "user"}.${uid.slice(0, 4)}`.slice(0, 60);
}
async function syncFirebaseUserProfile(user) {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const name = (user.displayName?.trim() || user.email?.split("@")[0] || "Thành viên Google").slice(
    0,
    80
  );
  const email = (user.email || "").trim().slice(0, 254);
  const handle = buildSafeHandle(email, user.uid);
  const photoURL = (user.photoURL || "").trim().slice(0, 500);
  if (!user.emailVerified) {
    return { uid: user.uid, name, handle, email, photoURL };
  }
  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, "get" /* GET */, path);
  }
  if (!snap.exists()) {
    try {
      await setDoc(ref, {
        uid: user.uid,
        name,
        handle,
        email,
        photoURL,
        provider: "google",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, "create" /* CREATE */, path);
    }
    return { uid: user.uid, name, handle, email, photoURL };
  }
  const existing = snap.data();
  const nextName = (existing.name || name).slice(0, 80);
  const nextHandle = (existing.handle || handle).slice(0, 60);
  const nextPhoto = (photoURL || existing.photoURL || "").slice(0, 500);
  if (existing.email !== email || existing.photoURL !== nextPhoto) {
    try {
      await updateDoc(ref, {
        name: nextName,
        handle: nextHandle,
        email,
        photoURL: nextPhoto,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      handleFirestoreError(error, "update" /* UPDATE */, path);
    }
  }
  return {
    uid: user.uid,
    name: nextName,
    handle: nextHandle,
    email,
    photoURL: nextPhoto
  };
}
function formatFirebaseAuthError(error) {
  const code = typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";
  switch (code) {
    case "auth/popup-closed-by-user":
      return "Bạn đã đóng cửa sổ đăng nhập Google.";
    case "auth/popup-blocked":
      return "Trình duyệt đã chặn cửa sổ pop-up. Vui lòng cho phép pop-up và thử lại.";
    case "auth/cancelled-popup-request":
      return "Yêu cầu đăng nhập trước đó đã bị hủy.";
    case "auth/network-request-failed":
      return "Lỗi kết nối mạng khi đăng nhập Google. Vui lòng thử lại.";
    case "auth/unauthorized-domain":
      return "Tên miền hiện tại chưa được cấp phép trong Firebase Authentication.";
    case "auth/api-key-not-valid":
    case "auth/invalid-api-key":
      return "API Key Firebase trong dự án hiện không hợp lệ (auth/api-key-not-valid). Vui lòng dùng Email / Mã OTP hoặc kiểm tra lại khóa trong Firebase Console.";
    case "auth/operation-not-allowed":
      return "Đăng nhập Google chưa được bật trong Firebase Authentication (Sign-in method).";
    case "auth/configuration-not-found":
      return "Firebase Authentication chưa được kích hoạt cho dự án này.";
    default:
      return code ? `Không thể đăng nhập Google lúc này (${code}). Vui lòng thử Email / Mã OTP.` : "Không thể đăng nhập Google lúc này. Vui lòng thử lại.";
  }
}
async function signInWithFirebaseGoogle() {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}
async function signOutFirebase() {
  await signOut(auth);
}
export {
  OperationType,
  auth,
  db,
  formatFirebaseAuthError,
  googleProvider,
  handleFirestoreError,
  onAuthStateChanged,
  signInWithFirebaseGoogle,
  signOutFirebase,
  syncFirebaseUserProfile,
  testConnection
};
