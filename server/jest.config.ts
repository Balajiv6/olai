import type { Config } from 'jest';

const config: Config = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/*.test.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
  coverageThreshold: { global: { lines: 80, functions: 75 } },
  setupFiles: ['<rootDir>/jest.env.ts'],
  globalSetup: '<rootDir>/jest.globalSetup.ts',
  globalTeardown: '<rootDir>/jest.globalTeardown.ts',
  maxWorkers: 1, // Run tests serially to avoid file locking issues
  testTimeout: 10000, // Increase timeout to 10s for integration tests
};

export default config;
