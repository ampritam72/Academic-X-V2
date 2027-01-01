# Academic X — no Google Cloud billing

This is the free-hosting route for the Android Google login and Xyra API update.
The existing Firebase project stays on Spark. Use a Render Free Docker web
service and a Groq Free API account. No Cloud Run service or billing activation
is required. Free usage has limits, so this is appropriate for a student demo
or small trial. It is not a guaranteed always-on production service.

## 1. Publish the fix branch

Use the included ZIP's Publish-Fix.cmd on Windows (Git and Python required).
Choose PUSH when you review the change summary. GitHub authentication happens
on your own computer. Alternatively use python3 publish.py in Cloud Shell.
The branch is fix/android-google-xyra-free. Keep main untouched until
the service and APK settings have been configured. Do not force-push.

## 2. Deploy Xyra to Render

- Open https://console.groq.com/keys with your own account. Create a key on the
  Free plan. Do not add billing or share the key.
- Open https://dashboard.render.com/ and select New > Web Service.
- Connect your GitHub repository ampritam72/Academic-X-V2 and choose the
  fix/android-google-xyra-free branch.
- Name: academic-x-xyra (or another available name)
- Runtime: Docker; Dockerfile: ./Dockerfile; Root Directory: leave blank.
- Region: Singapore; Instance type: Free ($0/month).
- Health Check Path: /api/health
- In Environment Variables set GROQ_API_KEY to your key directly in Render.
  Do not put it in GitHub source, VITE_ variables, APK, URLs, or chat.
- Review the price and select Deploy Web Service only when it is the free plan.
  The optional render.yaml provides the same settings if you prefer Blueprints.
- After deployment is Live, open the assigned HTTPS URL with /api/health
  appended. Expect JSON with status ok and services.aiConfigured true (this
  checks key presence, not actual model access).
- Keep the base HTTPS origin without /api/health for step 3.

The free web service sleeps after inactivity, and the next request may take
about a minute. The Android client warms up the service safely when a person
requests Xyra. It does not keep the free service alive in the background.
Groq Free model quotas and availability are shared by app users. New Groq
defaults use GPT-OSS 20B, GPT-OSS 120B and Qwen 3.8 27B; access depends on the
provider account and plan. Gemini remains available as optional fallback only
if a working server-side Gemini key is configured.

## 3. Link Firebase and GitHub

Use the same Google account that owns Firebase project gen-lang-client-0209541095.
In Cloud Shell (https://shell.cloud.google.com/) the required gcloud, Python,
Node and Java tools are normally installed. If gh is missing, install the
official Debian package with sudo apt-get update && sudo apt-get install -y gh.
Authenticate GH CLI on your own account, allowing workflow changes where needed:
gh auth login --hostname github.com --git-protocol https --web --scopes workflow

Enter the extracted Academic-X-V2 directory. Run:
```bash
python3 scripts/connect.py --render
```
On Windows, Setup-Free-Windows.cmd runs the same command. Python, Node 20+,
JDK/keytool, gcloud and gh must be installed there. Cloud Shell avoids these
local installations.

Check the account and package, choose the existing debug keystore or generate a
new stable one if unavailable, then type CONNECT. If the script asks you to enable
Google sign-in, use the Console URL it displays. Registering SHA fingerprints and
downloading the config does not require enabling billing. Keep the keystore
private and back it up. The script saves the Android config to your private home
directory even if a later step fails.

At the backend URL prompt paste the assigned Render HTTPS origin. The
--render mode never calls Cloud Run or creates a billing-dependent service.
Then type Y and review SET to store the three build settings in your own
GitHub repo. Leave BUILD blank until the corrected workflow is merged.
Key entry for AI is only on Render, never in this script or the APK.

## 4. Final build and test

Open the compare link shown by Publish-Fix, review the changes, create a pull
request, and merge after the offline checks pass. Once main is updated and the
GitHub settings are ready, GitHub Actions builds the Android APK. Use the
Academic-X-debug-apk artifact. If signing changed, Android may require removing
the old APK before installing; sync and back up important offline data first.

On the phone, use Google login and send Xyra a real question. The live backend
and Firebase owner account still require verification. For failures, share the
error text without tokens, passwords, provider keys or keystore files.

More details: START-HERE.md (that older guide also describes the optional paid
Cloud Run route, which you should skip for this free setup).
