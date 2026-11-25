import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadConnectionCode} from '../server/connection-code.mjs';

test('connection code survives reloads and concurrent startup; corrupt codes fail closed',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'guidescreen-code-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const file=join(dir,'private','code');
  const first=await loadConnectionCode(file);
  assert.match(first,/^[a-f0-9]{48}$/);
  assert.deepEqual(await Promise.all([loadConnectionCode(file),loadConnectionCode(file)]),[first,first]);
  await writeFile(file,'invalid');
  await assert.rejects(loadConnectionCode(file),/invalid/);
});
