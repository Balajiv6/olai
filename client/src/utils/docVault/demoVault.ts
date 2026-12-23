import { randomHex } from './docCrypto';
import { DocVault } from './docVault';
import { MemoryVaultStorage } from './memoryStorage';

export interface DemoSample { folder: string; files: { name: string; text: string }[] }

/**
 * Demo mode: a vault that lives only in memory, unlocked with a random password nobody knows, filled with small
 * sample text files. Real storage is never opened, so no real document can appear in demo mode.
 */
export async function createDemoVault(samples: DemoSample[]): Promise<DocVault> {
  const vault = new DocVault(new MemoryVaultStorage(), { iterations: 1_000, idleMs: Number.POSITIVE_INFINITY });
  await vault.create(`demo-${randomHex(16)}`);
  const enc = new TextEncoder();
  for (const s of samples) {
    const folder = await vault.createFolder(null, s.folder);
    for (const f of s.files) await vault.addFile(folder.id, { name: f.name, mime: 'text/plain', bytes: enc.encode(f.text) });
  }
  return vault;
}
