import fs from 'fs';
import os from 'os';
import path from 'path';

export default async function globalSetup() {
  const dir = path.join(os.tmpdir(), 'olai-test-data');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}
