import { removeE2EData } from './helpers/testDataCleanup';

async function globalTeardown() {
  console.log('🧹 Running global teardown: removing throwaway e2e data...');
  await removeE2EData();
  console.log('✅ E2E data removed.');
}

export default globalTeardown;
