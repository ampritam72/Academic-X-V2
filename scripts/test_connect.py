"""Offline setup tests. No account access or cloud resources are needed."""
import base64, json, unittest
from unittest.mock import patch
from pathlib import Path
import connect as c

hashes={'SHA_1':'a1'*20, 'SHA_256':'b2'*32}
android={'appId':'1:12:android:34','packageName':c.PACKAGE}
base='projects/'+c.PROJECT+'/androidApps'
raw=json.dumps({'client':[{'client_info':{'android_client_info':{'package_name':c.PACKAGE}},
    'oauth_client':[{'client_type':3},{'client_type':1,'android_info':{'certificate_hash':hashes['SHA_1']}}]}]}).encode()

class SetupTests(unittest.TestCase):
    def test_existing_registration_is_kept(self):
        def mock_api(path, payload=None, **kwargs):
            self.assertIsNone(payload)
            if path==base: return {'apps':[android]}
            if path==c.PROVIDER: return {'enabled':True}
            if path.endswith('/sha'): return {'certificates':[{'shaHash':v} for v in hashes.values()]}
            if path.endswith('/config'): return {'configFileContents':base64.b64encode(raw)}
            self.fail(path)
        with patch.object(c,'api',mock_api):
            self.assertEqual(c.register(hashes),raw)

    def test_new_android_app_and_missing_certificates(self):
        added=[]
        def mock_api(path,payload=None,method=None,**kwargs):
            if path==base and not payload: return {}
            if path==base:
                self.assertEqual(payload['packageName'],c.PACKAGE)
                return {'name':'operations/example'}
            if path=='operations/example': return {'done':True,'response':android}
            if path==c.PROVIDER: return {'enabled':True}
            if path.endswith('/sha'):
                if payload: added.append(payload)
                return {}
            if path.endswith('/config'): return {'configFileContents':base64.b64encode(raw)}
            self.fail(path)
        with patch.object(c,'api',mock_api),patch.object(c.time,'sleep'):
            self.assertEqual(c.register(hashes),raw)
            self.assertEqual({x['certType']:x['shaHash'] for x in added},hashes)

    def test_cloud_source_contains_only_the_api(self):
        commands=[]
        def fake(*args,**opts):
            commands.append(args)
            self.assertNotIn('test-secret-0001',' '.join(args))
            if args[0:2]==('secrets','create'): self.assertEqual(opts['data'],b'test-secret-0001')
            if args[:3]==('secrets','versions','list'): return '[{"name":"secrets/example/versions/1"}]'
            if args[:2]==('run','deploy'):
                root=Path(next(a.split('=',1)[1] for a in args if a.startswith('--source=')))
                files={p.relative_to(root).as_posix() for p in root.rglob('*') if p.is_file()}
                self.assertEqual(files,{'server/aiRouter.ts','server/fbSync.ts','server/security.ts','Dockerfile','package-lock.json','package.json','firebase-applet-config.json','server.ts','.dockerignore','.gcloudignore'})
                self.assertIn('--update-secrets=GEMINI_API_KEY=academic-x-gemini:1',args)
            if args[:3]==('run','services','describe'): return 'https://api.example.org'
            return '[]'
        with patch.object(c,'gcloud',fake), patch.object(c,'confirm'),patch('builtins.input',return_value=''),patch.object(c.sys.stdin,'isatty',return_value=True),patch.object(c.getpass,'getpass',return_value='test-secret-0001'):
            self.assertEqual(c.deploy(),'https://api.example.org')
            self.assertTrue(any(x[:2]==('run','deploy') for x in commands))

    def test_preview_workflow_never_replaces_existing_service(self):
        def fake(*args,**opts):
            if args[:2]==('services','enable'): return ''
            if args[:3]==('run','services','list'): return json.dumps([{'metadata':{'name':c.SERVICE},'status':{'url':'https://api.example.org'}}])
            self.fail(args[:2])
        with patch.object(c,'gcloud',fake),patch.object(c,'confirm'):
            self.assertEqual(c.deploy(),'https://api.example.org')

    def test_render_mode_never_deploys_cloud_run(self):
        with patch.object(c,'deploy') as deploy, patch('builtins.input',return_value=''):
            with self.assertRaisesRegex(RuntimeError,'Free web service'):
                c.select_origin(True)
            deploy.assert_not_called()
        with patch.object(c,'deploy') as deploy, patch('builtins.input',return_value=' https://academic-x.onrender.com/ '):
            self.assertEqual(c.select_origin(True),'https://academic-x.onrender.com')
            deploy.assert_not_called()

    def test_github_does_not_receive_provider_keys(self):
        sent=[]
        def gh(*args,**opts):
            self.assertNotIn('secret-value',' '.join(args))
            if args[1]=='repo': return 'example/academic-x'
            sent.append((args,opts))
        with patch.object(c,'call',gh),patch.object(c,'confirm'),patch.object(c,'KEYSTORE') as k,patch('builtins.input',return_value=''):
            k.read_bytes.return_value=b'test-keystore'
            c.github('https://github.com/example/academic-x.git',b'secret-value','https://api.example.org')
        self.assertEqual([row[0][3] for row in sent], ['GOOGLE_SERVICES_JSON','ANDROID_DEBUG_KEYSTORE_BASE64','VITE_API_BASE_URL'])
        self.assertEqual(sent[0][1]['data'],b'secret-value')

if __name__=='__main__': unittest.main()
