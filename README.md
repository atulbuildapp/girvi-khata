# गिरवी खाता

दो app: **गिरवी** (`app/girvi`) और **Developer** (`app/developer`)। Web, Android APK और Windows EXE। खर्च ₹0।

`app/shared/config.js` खाली रहने तक app **डेमो मोड** में चलता है (गिरवी: `demo` / `demo123`, developer: कोई भी ईमेल / `admin123`)।

## चालू करने के तरीके (computer से करें)

### 1. Firebase (करीब 10 मिनट)
1. https://console.firebase.google.com → **Add project** (Analytics बंद कर सकते हैं)। Plan **Spark (free)** ही रहने दें, card न जोड़ें।
2. **Authentication → Get started → Email/Password → Enable**।
3. **Firestore Database → Create database** → Location `asia-south1 (Mumbai)` → Production mode।
4. **Firestore → Rules** में `firestore.rules` फाइल का पूरा text paste करके **Publish** करें। यह सबसे जरूरी step है।
5. **Authentication → Users → Add user**: अपना developer ईमेल और मजबूत password। बने हुए user का **User UID** copy करें।
6. **Firestore → Data → Start collection** `admins` → Document ID = वही UID → कोई एक field (जैसे `role` = `developer`) → Save।
7. **Project settings → Your apps → Web (`</>`)** → app register करें → दिखे हुए `firebaseConfig` के मान `app/shared/config.js` में भरें।

### 2. GitHub
1. https://github.com पर नया **Public** repository बनाएँ (free Pages के लिए Public जरूरी है)।
2. **Add file → Upload files** से इस folder के अंदर की सारी चीजें drag करें और Commit करें।
   अगर `.github` folder नहीं आया, तो **Add file → Create new file** में नाम `.github/workflows/build.yml` लिखकर उस फाइल का text paste करें।
3. **Settings → Pages → Source: GitHub Actions**।
4. **Actions** tab → **Build apps** → **Run workflow**।

### 3. App लें
- **Web:** `https://<आपका-username>.github.io/<repo>/girvi/` और `.../developer/`
- **APK / EXE:** Actions → पूरा हुआ run → नीचे **Artifacts** से download करें (zip के अंदर फाइल होती है)।

### 4. पहला इस्तेमाल
Developer app में लॉगिन करें → दुकान का नाम, ID, password बनाएँ → वही ID/password दुकानदार को दें।

## हिसाब के नियम (`app/shared/calc.js`)
- ब्याज 2% प्रति महीना (हर लोन पर बदल सकते हैं)।
- पूरे महीने + बचे दिन (महीना = 30 दिन)। लोन वाले दिन और भुगतान वाले दिन, दोनों का ब्याज जुड़ता है।
  उदाहरण: ₹10,000, 1 जनवरी → 31 जनवरी = ₹200; 1 फरवरी को = ₹206.67।
- लोन की तारीख से हर 12 महीने पर बकाया ब्याज मूलधन में जुड़ता है।
- भुगतान पहले ब्याज में, बचा हुआ मूलधन में।
- सामान वापस देने से ब्याज नहीं रुकता; वह पैसा चुकने पर रुकता है।

## जानने लायक बातें
- Free limit (सभी दुकानों की मिलाकर): 1 GB डाटा, 50,000 read/दिन, 20,000 write/दिन। App खुलने पर हर क्लाइंट और हर लोन 1-1 read लेता है।
- Cloud Storage के लिए अब Firebase का paid plan चाहिए, इसलिए फोटो छोटी करके Firestore में रखी जाती है (क्लाइंट फोटो ≤20 KB, ID फोटो ≤60 KB)।
- चलाने के लिए internet चाहिए।
- APK "debug" signed है (Play Store के लिए नहीं)। नया version डालने से पहले पुराना uninstall करें; डाटा Firebase में सुरक्षित रहता है।
- Password reset पर दुकान का डाटा वैसा ही रहता है और पुराना password तुरंत बंद हो जाता है।
  Firebase में पुराना बेकार user पड़ा रहता है; चाहें तो Console से हटा दें।
- Developer app क्लाइंट का डाटा नहीं दिखाता, पर Firebase Console का मालिक database देख सकता है।
- Backup free plan में अपने आप नहीं होता।

## जाँच
`node --test tests/calc.test.mjs` और `python3 tests/e2e.py <screenshot-folder>` (Playwright चाहिए)।
