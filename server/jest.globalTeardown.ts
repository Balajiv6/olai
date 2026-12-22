import fs from 'fs';
import os from 'os';
import path from 'path';

export default async function globalTeardown() {
  fs.rmSync(path.join(os.tmpdir(), 'olai-test-data'), { recursive: true, force: true });
}
