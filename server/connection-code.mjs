import {randomBytes} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export async function loadConnectionCode(file=fileURLToPath(new URL('../.local/connection-code',import.meta.url))) {
  await mkdir(dirname(file),{recursive:true,mode:0o700});
  try {
    await writeFile(file,randomBytes(24).toString('hex'),{flag:'wx',mode:0o600});
  } catch(error) {
    if(error.code!=='EEXIST')throw error;
  }
  const code=(await readFile(file,'utf8')).trim();
  if(!/^[a-f0-9]{48}$/.test(code))throw new Error('Saved connection code is invalid. Remove .local/connection-code and restart to create a new code.');
  return code;
}
