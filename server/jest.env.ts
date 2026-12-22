// Runs before every test file: point the server at a throwaway data folder.
import os from 'os';
import path from 'path';
process.env.OLAI_DATA_DIR = path.join(os.tmpdir(), 'olai-test-data');
process.env.ENABLE_TEST_ENDPOINTS = '1';
