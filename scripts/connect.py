"""Academic X owner setup. Uses the owner's local gcloud and GitHub CLI sessions."""
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
import base64, getpass, hashlib, json, os, re, shutil, subprocess, sys, tempfile, time, warnings

ROOT = Path(__file__).resolve().parents[1]
CFG = json.loads((ROOT / 'firebase-applet-config.json').read_text(encoding='utf-8'))
PROJECT = CFG['projectId']
PACKAGE = 'com.academicx.vucse'
FIREBASE = 'https://firebase.googleapis.com/v1beta1/'
PROVIDER = 'https://identitytoolkit.googleapis.com/admin/v2/projects/' + PROJECT + '/defaultSupportedIdpConfigs/google.com'
STATE = Path.home() / '.academic-x' / PROJECT
REGION = 'asia-south1'
SERVICE = 'academic-x-xyra'
KEYSTORE = STATE / 'academic-x-debug.jks'

def exe(name):
    path = shutil.which(name)
    if not path:
        raise RuntimeError('Missing ' + name + '. See START-HERE.md. You can also use Google Cloud Shell.')
    return path

def call(*cmd, data=None, capture=True, env=None):
    result = subprocess.run([exe(cmd[0]), *cmd[1:]], cwd=ROOT, input=data,
        stdout=subprocess.PIPE if capture else None, env=env)
    if result.returncode:
        raise RuntimeError(cmd[0] + ' ' + cmd[1] + ' failed. Fix the error above and retry.')
    return (result.stdout or b'').decode('utf-8','replace').strip()

def gcloud(*args, **kw):
    return call('gcloud', *args, '--project='+PROJECT, **kw)

def confirm(msg, word):
    if input(msg + '\nType '+word+' to continue: ').strip() != word:
        raise RuntimeError('Cancelled. No further operations were run.')

def api(path, payload=None, method=None, optional=False):
    url = path if path == PROVIDER or path == PROVIDER+'?updateMask=enabled' else FIREBASE+path
    token = call('gcloud','auth','print-access-token')
    body = json.dumps(payload).encode() if payload is not None else None
    req = Request(url, data=body, method=method, headers={
        'Authorization':'Bearer '+token, 'Content-Type':'application/json', 'X-Goog-User-Project':PROJECT})
    try:
        with urlopen(req,timeout=40) as r:
            return json.load(r)
    except HTTPError as err:
        if optional and err.code==404: return None
        raise RuntimeError('Google returned HTTP '+str(err.code)+' for '+url.split('?')[0]+'. Check the active account, project, and Firebase permissions.') from None

def fingerprints(path):
    raw = subprocess.check_output([exe('keytool'),'-exportcert','-keystore',str(path),
        '-alias','androiddebugkey','-storepass','android'])
    return {'SHA_1':hashlib.sha1(raw).hexdigest(), 'SHA_256':hashlib.sha256(raw).hexdigest()}

def signing():
    STATE.mkdir(mode=0o700,parents=True,exist_ok=True)
    if not KEYSTORE.exists():
        source = input('Existing Android debug keystore path, or Enter to generate a new private test key: ').strip().strip('"')
        if source:
            src = Path(source).expanduser().resolve()
            fingerprints(src)
            shutil.copyfile(src, KEYSTORE)
        else:
            call('keytool','-genkeypair','-keyalg','RSA','-keysize','2048','-validity','10000',
                 '-storetype','JKS','-dname','CN=Android Debug,O=Android,C=US','-alias','androiddebugkey',
                 '-keystore',str(KEYSTORE),'-storepass','android','-keypass','android')
        KEYSTORE.chmod(0o600)
    hashes=fingerprints(KEYSTORE)
    print('Keep your test keystore private and backed up at', KEYSTORE)
    for k,v in hashes.items(): print(k,bytes.fromhex(v).hex(':').upper())
    return hashes

def register(hashes):
    base='projects/'+PROJECT+'/androidApps'
    apps=[]
    path=base
    while path:
        page=api(path)
        apps.extend(a for a in page.get('apps',[]) if a.get('packageName')==PACKAGE and a.get('state','ACTIVE')=='ACTIVE')
        path=base+'?'+urlencode({'pageToken':page['nextPageToken']}) if page.get('nextPageToken') else ''
    if len(apps)>1: raise RuntimeError('Multiple Android apps found for this package. Check Firebase Console.')
    if not apps:
        op=api(base,{'displayName':'Academic X','packageName':PACKAGE})
        for _ in range(35):
            if op.get('done'): break
            time.sleep(3)
            op=api(op['name'])
        if 'error' in op or not op.get('response',{}).get('appId'):
            raise RuntimeError('Android app registration is incomplete. Check Firebase and retry.')
        apps=[op['response']]
    app=base+'/'+apps[0]['appId']
    provider=api(PROVIDER,optional=True)
    if provider is None:
        print('Complete the one-time Google provider setup and select your project support email:')
        print('https://console.firebase.google.com/project/'+PROJECT+'/authentication/providers')
        input('Press Enter after saving Google sign-in in Firebase. ')
        provider=api(PROVIDER,optional=True)
        if not provider: raise RuntimeError('No Google sign-in provider yet. Save it in Firebase and retry.')
    if not provider.get('enabled'):
        api(PROVIDER+'?updateMask=enabled', {'name':'projects/'+PROJECT+'/defaultSupportedIdpConfigs/google.com','enabled':True},'PATCH')
        if not api(PROVIDER).get('enabled'): raise RuntimeError('Could not enable Google sign-in.')
    known={r['shaHash'].replace(':','').lower() for r in api(app+'/sha').get('certificates',[])}
    for kind, value in hashes.items():
        if value not in known:
            api(app+'/sha', {'shaHash':value,'certType':kind})
    for i in range(10):
        raw=base64.b64decode(api(app+'/config')['configFileContents'])
        conf=json.loads(raw)
        for item in conf.get('client',[]):
            if item.get('client_info',{}).get('android_client_info',{}).get('package_name')!=PACKAGE: continue
            oauth=item.get('oauth_client',[])
            if (any(c.get('client_type')==3 for c in oauth) and
                any(c.get('client_type')==1 and c.get('android_info',{}).get('certificate_hash','').replace(':','').lower()==hashes['SHA_1'] for c in oauth)):
                return raw
        if i<9: time.sleep(5)
    raise RuntimeError('Waiting for Firebase to issue the OAuth clients. Verify Google sign-in, package and SHA-1, then retry in a few minutes.')

def deploy():
    print('Cloud Run target:', PROJECT, REGION, SERVICE)
    confirm('This creates a public API with Firebase-protected chat, a dedicated runtime identity and a Secret Manager secret. Cloud Build, Cloud Run, storage and AI usage can incur charges. It does not enable billing.', 'DEPLOY')
    gcloud('services','enable','run.googleapis.com','cloudbuild.googleapis.com','artifactregistry.googleapis.com',
           'iam.googleapis.com','secretmanager.googleapis.com',capture=False)
    services=json.loads(gcloud('run','services','list','--region='+REGION,'--format=json(metadata.name,status.url)') or '[]')
    for row in services:
        if row['metadata']['name']==SERVICE:
            print('Existing service found. Keeping it unchanged and checking its URL.')
            return row['status']['url']
    choice=input('AI provider for the new service [Gemini/Groq, default Gemini]: ').strip().lower() or 'gemini'
    if choice not in ('gemini','groq'): raise RuntimeError('Unknown provider.')
    field=choice.upper()+'_API_KEY'
    secret='academic-x-'+choice
    account=SERVICE+'@'+PROJECT+'.iam.gserviceaccount.com'
    if not sys.stdin.isatty(): raise RuntimeError('Use an interactive terminal for secret entry.')
    keys=json.loads(gcloud('secrets','list','--format=json(name)') or '[]')
    exists=any(k['name'].split('/')[-1]==secret for k in keys)
    if not exists:
        with warnings.catch_warnings():
            warnings.simplefilter('error',getpass.GetPassWarning)
            key=getpass.getpass('Paste '+field+' here only (hidden, never put it in the APK or Git): ').strip()
        if len(key)<10: raise RuntimeError('A real API key is required.')
        gcloud('secrets','create',secret,'--replication-policy=automatic','--data-file=-',data=key.encode())
        del key
    else:
        confirm('Reuse the existing secret '+secret+' for this API?', 'REUSE')
    accounts=json.loads(gcloud('iam','service-accounts','list','--format=json(email)') or '[]')
    if not any(a.get('email')==account for a in accounts):
        gcloud('iam','service-accounts','create',SERVICE,'--display-name=Academic X API')
    gcloud('secrets','add-iam-policy-binding',secret,'--member=serviceAccount:'+account,
           '--role=roles/secretmanager.secretAccessor','--condition=None')
    versions=json.loads(gcloud('secrets','versions','list',secret,'--filter=state:ENABLED','--format=json(name)') or '[]')
    if not versions: raise RuntimeError('The selected secret has no enabled versions.')
    version=max(int(v['name'].split('/')[-1]) for v in versions)
    # Stage a precise set of server sources. Neither app history nor credentials are uploaded.
    with tempfile.TemporaryDirectory() as tmp:
        out=Path(tmp)
        (out/'server').mkdir()
        for name in ('server.ts','package.json','package-lock.json','firebase-applet-config.json','Dockerfile','.dockerignore','.gcloudignore'):
            shutil.copyfile(ROOT/name,out/name)
        for name in ('aiRouter.ts','fbSync.ts','security.ts'):
            shutil.copyfile(ROOT/'server'/name,out/'server'/name)
        gcloud('run','deploy',SERVICE,'--source='+str(out),'--region='+REGION,'--service-account='+account,
           '--allow-unauthenticated','--min-instances=0','--max-instances=1','--memory=512Mi','--timeout=120s',
           '--update-secrets='+field+'='+secret+':'+str(version),capture=False)
    return gcloud('run','services','describe',SERVICE,'--region='+REGION,'--format=value(status.url)')

def github(repo,raw,base):
    repo=repo.strip().rstrip('/').removesuffix('.git').removeprefix('https://github.com/')
    if not re.fullmatch(r'[a-zA-Z0-9-]+/[a-zA-Z0-9_.-]+',repo): raise RuntimeError('Expected GitHub owner/repository.')
    name=call('gh','repo','view',repo,'--json','nameWithOwner','--jq','.nameWithOwner')
    if name.lower()!=repo.lower(): raise RuntimeError('Verify the repository owner and name.')
    confirm('Update GOOGLE_SERVICES_JSON, ANDROID_DEBUG_KEYSTORE_BASE64 and VITE_API_BASE_URL on '+name+'? Only proceed if you control its workflows. Existing values will be replaced. Release signing is untouched.', 'SET')
    call('gh','secret','set','GOOGLE_SERVICES_JSON','--repo',repo,data=raw)
    call('gh','secret','set','ANDROID_DEBUG_KEYSTORE_BASE64','--repo',repo,data=base64.b64encode(KEYSTORE.read_bytes()))
    call('gh','variable','set','VITE_API_BASE_URL','--repo',repo,'--body',base)
    print('GitHub is configured. No code was pushed.')
    if input('After merging the fix into main, type BUILD to start the updated workflow. Otherwise press Enter: ').strip()=='BUILD':
        call('gh','workflow','run','build-apk.yml','--repo',repo,'-f','build_type=debug',capture=False)
        print('Track the build at https://github.com/'+repo+'/actions/workflows/build-apk.yml')

def select_origin(render_only=False):
    base=input('Deployed Render HTTPS origin (or another live Express URL): ' if render_only else
               'Deployed Express HTTPS origin, or Enter to set up Google Cloud Run: ').strip().rstrip('/')
    if not base and render_only:
        raise RuntimeError('Deploy the Free web service on Render first, then retry with its HTTPS URL. No Cloud Run or billing changes made.')
    return base or deploy()

def main():
    render_only='--render' in sys.argv[1:]
    if render_only:
        print('Free hosting mode. This will not create Cloud Run resources or enable billing.')
    os.chdir(ROOT)
    for name in ['node','keytool','gcloud']: exe(name)
    if int(call('node','-p','process.versions.node.split(".")[0]'))<20: raise RuntimeError('Use Node.js 20 or newer for setup, 24 for Android builds.')
    owner=call('gcloud','auth','list','--filter=status:ACTIVE','--format=value(account)')
    if not owner: raise RuntimeError('Sign in with gcloud auth login and retry.')
    print('Account:',owner,'\nFirebase project:',PROJECT,'\nAndroid package:',PACKAGE)
    hashes=signing()
    confirm('Register the app and its test fingerprints if absent and enable Google sign-in for this Firebase project?', 'CONNECT')
    raw=register(hashes)
    print('Firebase is ready.')
    STATE.mkdir(mode=0o700,parents=True,exist_ok=True)
    config=STATE/'google-services.json'
    config.write_bytes(raw)
    config.chmod(0o600)
    print('Firebase Android JSON saved privately at',config)
    base=select_origin(render_only)
    env=dict(os.environ,AX_ORIGIN=base,AX_SHA1=hashes['SHA_1'])
    # Keep raw Android config out of the command line and process logs.
    program="""import {checkBackend,validateGoogle} from './scripts/config.mjs';
import fs from 'node:fs';
try {
validateGoogle(fs.readFileSync(0,'utf8'),process.env.AX_SHA1);
await checkBackend(process.env.AX_ORIGIN);
} catch (e) { console.error(e.message);process.exitCode=1; }"""
    call('node','--input-type=module','-e',program,data=raw,env=env)
    print('Checked the Android OAuth client, API health and both CORS requests at',base)
    STATE.mkdir(mode=0o700,parents=True,exist_ok=True)
    for file,data in [('google-services.json',raw),('origin.txt',base.encode())]:
        dest=STATE/file
        dest.write_bytes(data)
        dest.chmod(0o600)
    print('Local setup saved under',STATE)
    repo=input('Use ampritam72/Academic-X-V2? Type Y, enter another owner/name or press Enter for local only: ').strip()
    if repo.lower() in ('y','yes'): repo='ampritam72/Academic-X-V2'
    if repo: github(repo,raw,base)
    else: print('Use npm run android:local with Node 24, JDK 21 and Android SDK installed.')

if __name__=='__main__':
    try:
        main()
    except (RuntimeError, OSError, ValueError, KeyError, subprocess.CalledProcessError, KeyboardInterrupt, EOFError, getpass.GetPassWarning) as e:
        print('Setup stopped:',str(e) if not isinstance(e,subprocess.CalledProcessError) else 'Check the local debug keystore.', file=sys.stderr)
        sys.exit(1)
