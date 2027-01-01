import {execFileSync} from 'node:child_process';
for (const provider of ['groq','gemini']) {
  console.log('Testing Express with simulated ' + provider + ' and Firebase responses');
  execFileSync(process.execPath, ['--test', 'scripts/api-smoke.test.mjs'], {
    stdio:'inherit', env:{...process.env,AX_TEST_PROVIDER:provider}
  });
}
