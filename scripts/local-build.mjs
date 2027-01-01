import {homedir} from 'node:os';
import {join, resolve} from 'node:path';
import {readFileSync, existsSync, copyFileSync, chmodSync, readdirSync, statSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {web,validateGoogle,requireOrigin} from './config.mjs';

const state=join(homedir(),'.academic-x',web.projectId);
const win=process.platform==='win32';
const e={...process.env};
const read=p=>readFileSync(join(state,p),'utf8').trim();
function run(bin,args,cwd=process.cwd()) {
  execFileSync(bin,args,{cwd,env:e,stdio:'inherit',shell:win && bin.endsWith('.bat')});
}
try {
  if (!existsSync(join(state,'origin.txt'))) throw new Error('Run scripts/connect.py first.');
  e.VITE_API_BASE_URL=requireOrigin(read('origin.txt'));
  e.AX_DEBUG_STORE=join(state,'academic-x-debug.jks');
  e.CAP_DEBUG='true';
  e.ANDROID_VERSION_CODE=e.ANDROID_VERSION_CODE || '13';
  const der=execFileSync('keytool',['-exportcert','-keystore',e.AX_DEBUG_STORE,'-alias','androiddebugkey','-storepass','android']);
  e.AX_SHA1=createHash('sha1').update(der).digest('hex');
  const raw=read('google-services.json');
  validateGoogle(raw,e.AX_SHA1);
  const target=resolve('google-services.json');
  if (existsSync(target) && readFileSync(target,'utf8').trim()!==raw)
    throw new Error('A different google-services.json already exists in this folder. Keep a backup and resolve the conflict.');
  if (!existsSync(target)) copyFileSync(join(state,'google-services.json'),target);
  delete e.GOOGLE_SERVICES_JSON;
  const sdk=e.ANDROID_HOME || e.ANDROID_SDK_ROOT;
  if (!sdk) throw new Error('Set ANDROID_HOME to your Android SDK directory. See START-HERE.md.');
  run(process.execPath,['scripts/android.mjs','sync']);
  const android=resolve('android');
  if (win) {
    run('powershell.exe',['-NoProfile','-NonInteractive','-File',resolve('scripts/brand-android.ps1')]);
  } else run('bash',['scripts/brand-android.sh']);
  const gradle=join(android,win?'gradlew.bat':'gradlew');
  if (!win) chmodSync(gradle,0o755);
  run(gradle,[':app:processDebugGoogleServices',':app:assembleDebug','--no-daemon'],android);
  const out=join(android,'app/build/outputs/apk/debug/app-debug.apk');
  if (!statSync(out).size) throw new Error('Missing APK output.');
  const tools=join(sdk,'build-tools');
  const version=readdirSync(tools).filter(v=>/^\d+(\.\d+)+$/.test(v)).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true})).pop();
  const tool=join(tools,version);
  const cert=execFileSync('java',['-jar',join(tool,'lib/apksigner.jar'),'verify','--print-certs',out],{encoding:'utf8'});
  const actual=cert.match(/certificate SHA-1 digest:\s*([0-9a-f]{40})/i)?.[1]?.toLowerCase();
  if (actual!==e.AX_SHA1) throw new Error('Unexpected APK signer.');
  const values=execFileSync(join(tool,win?'aapt2.exe':'aapt2'),['dump','resources',out],{encoding:'utf8',maxBuffer:16*1024*1024});
  for (const k of ['google_app_id','google_api_key','project_id','default_web_client_id'])
    if (!new RegExp('string/'+k+'(\\s|$)').test(values)) throw new Error('Missing Android resource '+k);
  copyFileSync(out,resolve('Academic-X-debug.apk'));
  console.log('Verified test APK:',resolve('Academic-X-debug.apk'));
} catch (err) {
  console.error('Build stopped:',err.message);process.exitCode=1;
}
