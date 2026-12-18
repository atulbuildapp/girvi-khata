import { initializeApp, deleteApp } from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js';
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  inMemoryPersistence,
  setPersistence,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js';
import { getFirestore, doc, getDoc, getDocs, collection, runTransaction, writeBatch, serverTimestamp,deleteDoc }
  from 'https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js';
import { firebaseConfig } from './config.js';
import { AppError, cleanLoginId, khataKey, newId } from './util.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
let shopId = null;

const read = async (...p) => { const s = await getDoc(doc(db, ...p)); return s.exists() ? s.data() : null; };
const list = async (...p) => (await getDocs(collection(db, ...p))).docs.map(d => ({ id: d.id, ...d.data() }));
const sh = (...p) => ['shops', shopId, ...p];

// किसी दुकान के collection के सभी documents हटाना
async function deleteShopCollection(shopId, collectionName) {
  const ref = collection(db, 'shops', shopId, collectionName);
  const snapshot = await getDocs(ref);

  const docs = snapshot.docs;

  for (let i = 0; i < docs.length; i += 450) {
    const batch = writeBatch(db);

    docs.slice(i, i + 450).forEach(item => {
      batch.delete(item.ref);
    });

    await batch.commit();
  }
}

// developer के login को छेड़े बिना नया Auth user बनाने के लिए दूसरा Firebase instance
async function newAuthUser(password) {
  const second = initializeApp(firebaseConfig, 'maker-' + newId());
  try {
    const a = getAuth(second);
    await setPersistence(a, inMemoryPersistence);
    const email = `u${newId()}@girvi.example.com`;
    const { user } = await createUserWithEmailAndPassword(a, email, password);
    await signOut(a);
    return { uid: user.uid, email };
  } finally { await deleteApp(second); }
}

export default {
  // ---------- गिरवी app ----------
  async restore() {
    await auth.authStateReady();
    if (!auth.currentUser) return null;
    const u = await read('users', auth.currentUser.uid);
    if (!u || !u.active) { await signOut(auth); return null; }
    shopId = u.shopId;
    const s = await read('shops', shopId);
    return { shopId, loginId: u.loginId, shopName: s?.shopName || u.loginId };
  },
  async login(loginId, password) {
    const l = await read('logins', cleanLoginId(loginId));
    if (!l) throw new AppError('badLogin');
    await signInWithEmailAndPassword(auth, l.email, password).catch(() => { throw new AppError('badLogin'); });
    const session = await this.restore();
    if (!session) throw new AppError('blocked');
    return session;
  },
  logout: () => signOut(auth),

  async changePassword(currentPassword, newPassword) {
  const user = auth.currentUser;

  if (!user || !user.email) {
    throw new AppError('badLogin');
  }

  const credential = EmailAuthProvider.credential(
    user.email,
    currentPassword
  );

  await reauthenticateWithCredential(user, credential)
    .catch(() => {
      throw new AppError('badLogin');
    });

  await updatePassword(user, newPassword);
},

  async load() {
    const [clients, loans] = await Promise.all([list(...sh('clients')), list(...sh('loans'))]);
    return { clients, loans };
  },
  getPhotos: id => read(...sh('photos', id)),
  async addClient(data, photos) {
    const id = newId(), k = doc(db, ...sh('khata', khataKey(data.khata)));
    await runTransaction(db, async tx => {
      if ((await tx.get(k)).exists()) throw new AppError('khataUsed');
      tx.set(k, { clientId: id });
      tx.set(doc(db, ...sh('clients', id)), data);
      tx.set(doc(db, ...sh('photos', id)), photos);
    });
    return { id, ...data };
  },
  async updateClient(id, data, photos) {
    const b = writeBatch(db);
    b.update(doc(db, ...sh('clients', id)), data);
    if (Object.keys(photos).length) b.set(doc(db, ...sh('photos', id)), photos, { merge: true });
    await b.commit();
  },
  async deleteClient(c) {
    const b = writeBatch(db);
    b.delete(doc(db, ...sh('clients', c.id)));
    b.delete(doc(db, ...sh('photos', c.id)));
    b.delete(doc(db, ...sh('khata', khataKey(c.khata))));
    await b.commit();
  },
  async addLoan(data) {
    const id = newId(), b = writeBatch(db);
    b.set(doc(db, ...sh('loans', id)), data);
    await b.commit();
    return { id, ...data };
  },
  async updateLoan(id, change) {
    const ref = doc(db, ...sh('loans', id));
    return runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      const next = change(snap.data());
      tx.set(ref, next);
      return { id, ...next };
    });
  },
  async deleteLoan(id) { const b = writeBatch(db); b.delete(doc(db, ...sh('loans', id))); await b.commit(); },

  // ---------- developer app ----------
  async devRestore() {
    await auth.authStateReady();
    const u = auth.currentUser;
    if (!u) return null;
    const ok = await getDoc(doc(db, 'admins', u.uid)).then(s => s.exists()).catch(() => false);
    if (!ok) { await signOut(auth); return null; }
    return { email: u.email };
  },
  async devLogin(email, password) {
    await signInWithEmailAndPassword(auth, email, password).catch(() => { throw new AppError('badLogin'); });
    const s = await this.devRestore();
    if (!s) throw new AppError('notAdmin');
    return s;
  },
  listShops: () => list('shops'),
  async createShop(loginId, shopName, password) {
    if (await read('logins', loginId)) throw new AppError('idUsed');
    const { uid, email } = await newAuthUser(password);
    const id = newId();
    await runTransaction(db, async tx => {
      const lr = doc(db, 'logins', loginId);
      if ((await tx.get(lr)).exists()) throw new AppError('idUsed');
      tx.set(lr, { email });
      tx.set(doc(db, 'users', uid), { shopId: id, loginId, active: true });
      tx.set(doc(db, 'shops', id), { loginId, shopName, uid, active: true, createdAt: serverTimestamp() });
    });
  },
  // नया Auth user बनाकर उसी दुकान से जोड़ते हैं; पुराना password तुरंत बेकार हो जाता है
  async resetPassword(shop, password) {
    const { uid, email } = await newAuthUser(password);
    const b = writeBatch(db);
    b.set(doc(db, 'users', uid), { shopId: shop.id, loginId: shop.loginId, active: shop.active });
    b.delete(doc(db, 'users', shop.uid));
    b.set(doc(db, 'logins', shop.loginId), { email });
    b.update(doc(db, 'shops', shop.id), { uid });
    await b.commit();
  },
  async setActive(shop, active) {
    const b = writeBatch(db);
    b.update(doc(db, 'users', shop.uid), { active });
    b.update(doc(db, 'shops', shop.id), { active });
    await b.commit();
  },
  async deleteShop(shop) {
  if (!shop || !shop.id || !shop.loginId) {
    throw new AppError('invalidData');
  }

  const collections = ['clients', 'loans', 'photos', 'khata'];

  for (const name of collections) {
    const snapshot = await getDocs(
      collection(db, 'shops', shop.id, name)
    );

    for (let i = 0; i < snapshot.docs.length; i += 450) {
      const batch = writeBatch(db);

      snapshot.docs.slice(i, i + 450).forEach(item => {
        batch.delete(item.ref);
      });

      await batch.commit();
    }
  }

  await deleteDoc(doc(db, 'logins', shop.loginId));

  if (shop.uid) {
    await deleteDoc(doc(db, 'users', shop.uid));
  }

  await deleteDoc(doc(db, 'shops', shop.id));

  return true;
},
};
