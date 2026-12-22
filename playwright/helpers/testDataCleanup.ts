import fs from 'fs/promises';
import { E2E_DATA_DIR } from './env';

/** Start every run from an empty throwaway data folder (never the real server/data). */
export async function resetE2EData(): Promise<void> {
  await fs.rm(E2E_DATA_DIR, { recursive: true, force: true });
  await fs.mkdir(E2E_DATA_DIR, { recursive: true });
}

/** Remove the throwaway data folder after the run. */
export async function removeE2EData(): Promise<void> {
  await fs.rm(E2E_DATA_DIR, { recursive: true, force: true });
}
