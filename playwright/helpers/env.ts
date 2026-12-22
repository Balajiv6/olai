import os from 'os';
import path from 'path';

/**
 * End-to-end tests run against their OWN server + client on separate ports and a throwaway data
 * folder, so they can never read, rename or delete the real data in server/data.
 */
export const E2E_SERVER_PORT = Number(process.env.E2E_SERVER_PORT || 3199);
export const E2E_CLIENT_PORT = Number(process.env.E2E_CLIENT_PORT || 5199);
export const E2E_API_URL = `http://localhost:${E2E_SERVER_PORT}/api`;
export const E2E_CLIENT_URL = `http://localhost:${E2E_CLIENT_PORT}`;
export const E2E_DATA_DIR = path.join(os.tmpdir(), 'olai-e2e-data');
