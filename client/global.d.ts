// Ensures jest-dom matchers are available in all test files for TypeScript
import '@testing-library/jest-dom';
import { TestingLibraryMatchers } from '@testing-library/jest-dom/matchers';
import { Assertion } from 'vitest';

declare module 'vitest' {
	interface Assertion<T = any> extends TestingLibraryMatchers<T, void> {}
}
