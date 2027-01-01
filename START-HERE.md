# Academic X Android সেটআপ

বিলিং ছাড়া ব্যবহার করতে [FREE-SETUP.md](FREE-SETUP.md) অনুসরণ করো এবং `Setup-Free-Windows.cmd` অথবা `python3 scripts/connect.py --render` চালাও।

Google Sign-In ও Xyra-এর জন্য সংশোধিত সোর্স। এই সোর্স কোড থেকে GitHub Actions বা নিজের পিসিতে APK তৈরি করা যাবে। আসল অ্যাকাউন্ট সংযুক্ত করার পর নতুন APK বানাতে হবে।

**Firebase project** `gen-lang-client-0209541095`
**Android package** `com.academicx.vucse`

## Windows থেকে শুরু

১. [Academic-X-V2](https://github.com/ampritam72/Academic-X-V2) থেকে এই পরিবর্তনসহ সোর্স ডাউনলোড বা clone করো। ZIP হলে আলাদা ফোল্ডারে extract করো। একই ফোল্ডারে `package.json`, `Setup-Windows.cmd` ও `.github/workflows/build-apk.yml` থাকবে।

২. [Python 3.12](https://www.python.org/downloads/), [Node.js 24](https://nodejs.org/en/download), [JDK 21](https://adoptium.net/temurin/releases/?version=21), [Google Cloud CLI](https://cloud.google.com/sdk/docs/install) এবং GitHub ব্যবহার করলে [GitHub CLI](https://cli.github.com/) দরকার। নিজের পিসির PowerShell-এ একবার লগইন করো।

```powershell
gcloud auth login
gh auth login
```

৩. `Setup-Windows.cmd` ডাবল ক্লিক করো। Linux বা Google Cloud Shell থেকে চালাতে পারো `python3 scripts/connect.py`। স্ক্রিপ্টটি অ্যাকাউন্ট, project ও package দেখাবে। ভুল অ্যাকাউন্ট হলে সেখানেই থামো। Firebase project-এ app ও SHA যোগ করার অধিকার লাগবে।

৪. আগের **debug** keystore থাকলে তার path দাও। Enter চাপলে স্ক্রিপ্ট তোমার কম্পিউটারে নতুন স্থায়ী test keystore তৈরি করবে। এটি Play Store release key হিসেবে ব্যবহার কোরো না। `CONNECT` লিখলে প্রয়োজন অনুযায়ী Android app, SHA-1 ও SHA-256 নিবন্ধন হবে। আগে কখনও Google provider সেট করা না থাকলে [Firebase Authentication](https://console.firebase.google.com/project/gen-lang-client-0209541095/authentication/providers) খুলে Google চালু করে support email দিয়ে Save করো। বিদ্যমান disabled provider স্ক্রিপ্ট enable করতে পারে। এই প্রক্রিয়ায় পুরোনো fingerprint মুছবে না।

৫. আগে deploy করা Express backend থাকলে তার HTTPS ঠিকানা দাও। শেষে `/api`, `/api/ai` বা অন্য path যোগ কোরো না। AI Studio preview link কাজ করবে না। যদি আগে deploy না করে থাকো, Enter চাপলে Cloud Run-এর সেটআপ দেখাবে।

**খরচের বিষয়টি খেয়াল করো।** নতুন service তৈরির আগে স্ক্রিপ্ট `DEPLOY` চাইবে। Google Cloud-এর billing ও উপযুক্ত permissions লাগতে পারে। স্ক্রিপ্ট billing চালু করে না। Cloud Build, Cloud Run, Artifact Registry, Secret Manager ও AI provider ব্যবহারে খরচ হতে পারে। বিনা খরচে হবে এমন নিশ্চয়তা নেই। Google Cloud-এর নতুন deployment এড়াতে আগে চালু থাকা backend-এর ঠিকানা ব্যবহার করো।

নতুন service-এর নাম `academic-x-xyra`, region `asia-south1`। স্ক্রিপ্ট API চালু করে, আলাদা service account তৈরি করে, নির্বাচিত secret পড়ার অনুমতি দেয় এবং শুধু backend upload করে। আগে একই নামে service থাকলে সেটি বদলাবে না। Cloud Run-এ ফোন থেকে অনুরোধ পৌঁছাতে পারবে। AI chat-এর জন্য Firebase token লাগবে। নতুন service-এর জন্য **Gemini অথবা Groq যেকোনো একটির** key যথেষ্ট। শুধু নিজের terminal-এর গোপন input-এ দাও। এই key কখনও chat, GitHub source, `VITE_` variable বা APK-তে দিও না।

৬. API প্রস্তুত হলে স্ক্রিপ্ট `/api/health`, `/api/ai` ও `/api/ai/stream`-এর Android preflight পরীক্ষা করবে। `aiConfigured` শুধু key উপস্থিতি বোঝায়। আসল key, quota এবং model access যাচাই হবে প্রথম সফল chat-এ।

## GitHub থেকে APK

স্ক্রিপ্টে `Y` লিখলে `ampritam72/Academic-X-V2` বেছে নেবে। অন্য repo হলে `owner/repo` দাও। নাম মিলিয়ে `SET` লিখলে নিচের তিনটি setting তৈরি বা হালনাগাদ হবে। স্ক্রিপ্ট source push করে না। নিজের নিয়ন্ত্রণাধীন trusted repo বেছে নাও।

| GitHub Actions setting | কোথায় থাকে |
| --- | --- |
| `GOOGLE_SERVICES_JSON` | Secret, Firebase থেকে পাওয়া Android JSON |
| `ANDROID_DEBUG_KEYSTORE_BASE64` | Secret, তোমার স্থায়ী debug keystore |
| `VITE_API_BASE_URL` | Variable, যাচাই করা Express origin |

ঠিক করা workflow default branch-এ থাকলে `BUILD` লিখতে পারো। অন্যথায় পরিবর্তনগুলো main-এ merge করার পর GitHub-এ **Actions → Build Academic X Android APK → Run workflow → debug** বেছে নাও। সফল run-এর Artifacts থেকে `Academic-X-debug-apk` নামিয়ে extract করো। workflow আগের ১২ নম্বর build-এর পরের version code ব্যবহার করে। আরও নতুন build থাকলে `ANDROID_VERSION_CODE` variable-এ তার চেয়ে বড় পূর্ণসংখ্যা দাও।

**Release** তৈরি করতে আগের release keystore-র SHA-1 ও SHA-256 [Firebase Android settings](https://console.firebase.google.com/project/gen-lang-client-0209541095/settings/general)-এ যোগ করো। আপডেটেড JSON ব্যবহার করো। GitHub Secrets-এ `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` আগের মতো রেখে manual workflow-এর release বেছে নাও। Play App Signing ব্যবহার করলে Play-এর app signing certificate-ও Firebase-এ যুক্ত করো।

## GitHub ছাড়াও নিজের পিসিতে

স্ক্রিপ্টে repo-এর জায়গায় Enter চাপো। Android Studio থেকে Android SDK Platform 37.0, Android Build Tools 36.0.0 ও 37.0.0 এবং Platform Tools রাখো। `ANDROID_HOME` ও `JAVA_HOME` ঠিক করো। Linux-এ ImageMagick দরকার। Windows-এ PowerShell চালানোর অনুমতি থাকতে হবে। প্রজেক্ট ফোল্ডার থেকে চালাও।

```powershell
npm.cmd ci --legacy-peer-deps --ignore-scripts
npm.cmd run android:local
```

সফল হলে root folder-এ `Academic-X-debug.apk` পাবে। setup-এর স্থানীয় ফাইল থাকবে তোমার home directory-এর `.academic-x/gen-lang-client-0209541095/`-এ। সেগুলো ব্যক্তিগতভাবে backup রাখো। অন্য কম্পিউটারে setup চালালে আগের keystore-টি দাও।

## ফোনে শেষ পরীক্ষা

- আগের APK আলাদা signing key দিয়ে তৈরি হলে Android সরাসরি update নাও করতে পারে। গুরুত্বপূর্ণ offline data sync ও backup করে তারপর ইনস্টলের সিদ্ধান্ত নাও।
- **Continue with Google** চাপো। নিজের Google account বেছে নেওয়ার পর সঠিক profile খুলছে কি না দেখো।
- Xyra-তে “What is a stack?” পাঠাও। তারপর বাংলায় “উদাহরণ দাও” পাঠিয়ে streaming ও history দেখো।
- সমস্যা হলে error message, GitHub run-এর ব্যর্থ ধাপ আর সময় জানাও। কোনো token বা key দেখানো screenshot পাঠিও না।

## কী পরীক্ষা করা হয়েছে

স্থানীয়ভাবে TypeScript, web build, ১৫৪টি app ও configuration test, Gemini এবং Groq-এর অনুকরণে ১৪টি Express test এবং ৫টি setup test পাস করেছে। আলাদা পরীক্ষার signing key, Firebase fixture ও API origin দিয়ে Debug ও Release build তৈরি করে APK-এর resource, plugin, URL এবং certificate পরীক্ষা করা হয়েছে। এই test APK দুটি ব্যবহারকারীদের দেওয়ার জন্য নয়। Windows launcher, আসল Firebase login, live AI chat, Google Cloud deploy ও GitHub run-এর জন্য মালিকের অ্যাকাউন্টে আলাদা যাচাই প্রয়োজন।
