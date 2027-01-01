import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { loadEnv } from 'vite';
import { appId, checkBackend, requireOrigin, validateGoogle } from './config.mjs';
const read = path => readFileSync(path, 'utf8');
const set = (path, value) => writeFileSync(path, value, {mode:0o600});
const command = process.argv[2];
const run = (bin, ...args) => {
  const file = resolve('node_modules', bin === 'vite' ? 'vite/bin/vite.js' : '@capacitor/cli/bin/capacitor');
  const env = {...process.env};
  for (const k of Object.keys(env)) if (/GOOGLE_SERVICES_JSON|KEYSTORE|KEY_PASSWORD|API_KEY/.test(k)) delete env[k];
  execFileSync(process.execPath,[file,...args],{env,stdio:'inherit'});
};

function install(config) {
  const file = 'android/app/build.gradle';
  const root = read('android/build.gradle');
  let gradle = read(file);
  if (!root.includes('com.google.gms:google-services:') || !gradle.includes(appId))
    throw new Error('Unexpected Android template. Check the Google Services plugin and applicationId.');
  if (!gradle.includes("apply plugin: 'com.google.gms.google-services'"))
    gradle += "\napply plugin: 'com.google.gms.google-services'\n";
  const code = String(process.env.ANDROID_VERSION_CODE || '13');
  const name = process.env.ANDROID_VERSION_NAME || '1.0.1';
  if (!/^[1-9]\d{0,9}$/.test(code) || Number(code) > 2100000000 || !/^[0-9A-Za-z._+-]{1,60}$/.test(name))
    throw new Error('Invalid Android version name or code.');
  gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode ' + code)
    .replace(/versionName\s+"[^"]*"/, 'versionName "' + name + '"');
  if (!gradle.includes("apply from: 'academic-x-signing.gradle'"))
    gradle += "\napply from: 'academic-x-signing.gradle'\n";
  set(file,gradle);
  set('android/app/academic-x-signing.gradle', read('scripts/signing.gradle'));
  let vars = read('android/variables.gradle');
  vars = vars.replace(/^\s*rgcfaIncludeGoogle\s*=.*$/gm,'').replace(/ext\s*\{/, 'ext {\n    rgcfaIncludeGoogle = true');
  if (!vars.includes('rgcfaIncludeGoogle = true')) throw new Error('Android Gradle variables missing');
  set('android/variables.gradle',vars);
  const strings = 'android/app/src/main/res/values/strings.xml';
  set(strings, read(strings).replace(/\s*<string\b[^>]*name=["']default_web_client_id["'][^>]*>[^<]*<\/string>/g,''));
  set('android/app/google-services.json',JSON.stringify(config));
  const manifest = 'android/app/src/main/AndroidManifest.xml';
  let xml = read(manifest);
  for (const name of ['RECORD_AUDIO','MODIFY_AUDIO_SETTINGS','POST_NOTIFICATIONS','SCHEDULE_EXACT_ALARM']) {
    if (!xml.includes('android.permission.'+name)) xml=xml.replace('<application', '<uses-permission android:name="android.permission.'+name+'" />\n    <application');
  }
  set(manifest,xml);
  const rules = 'android/app/proguard-rules.pro';
  if (!read(rules).includes('AX Firebase resources')) {
    set(rules,read(rules)+'\n# AX Firebase resources and Capacitor reflection\n-keep class io.capawesome.capacitorjs.plugins.firebase.authentication.FirebaseAuthenticationPlugin { *; }\n');
  }
  mkdirSync('android/app/src/main/res/raw',{recursive:true});
  set('android/app/src/main/res/raw/ax_keep.xml',
    '<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@string/google_app_id,@string/google_api_key,@string/project_id,@string/default_web_client_id" />\n');
}

async function main() {
  const env = loadEnv('production', process.cwd(), ['VITE_API_BASE_URL']);
  const base = requireOrigin(process.env.VITE_API_BASE_URL || env.VITE_API_BASE_URL);
  if (command === 'backend') {
    await checkBackend(base);
    console.log('Xyra health and both Android preflights passed. A signed-in message is still needed.');
    return;
  }
  if (!['check','sync','cert'].includes(command)) throw new Error('Use check, sync, backend or cert.');
  const file = ['google-services.json','android/app/google-services.json'].find(p => existsSync(p));
  const input = process.env.GOOGLE_SERVICES_JSON || (file && read(file));
  const config = validateGoogle(input,command === 'cert' ? process.argv[3] || '' : process.env.AX_SHA1);
  if (command === 'cert') return console.log('APK signer matches the Firebase Android OAuth client.');
  await checkBackend(base);
  if (command === 'check') return console.log('Firebase metadata and Xyra API checks passed.');
  process.env.VITE_API_BASE_URL = base;
  run('vite','build');
  if (!existsSync('android/app/build.gradle')) run('cap','add','android');
  install(config);
  run('cap','sync','android');
  console.log('Configured Google Services and the native sign-in provider for ' + appId);
}
main().catch(error => { console.error('Academic X:',error.message);process.exitCode=1; });
