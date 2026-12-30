/**
 * Vitest setup for React Native tests
 * Enables React Native mock from __mocks__ directory
 */

import { vi } from 'vitest';
import Module from 'node:module';
import path from 'node:path';

// The workspace root holds React 19 for other adapters, while this package targets React 18.
// Libraries hoisted to the root (react-test-renderer, @testing-library/react-hooks) would
// otherwise load React 19, so resolve their React requires from this package instead.
const NodeModule = Module as any;
const packageModule = new NodeModule(__filename);
packageModule.filename = __filename;
packageModule.paths = NodeModule._nodeModulePaths(path.dirname(__filename));
const resolveFilename = NodeModule._resolveFilename;
NodeModule._resolveFilename = function (id: string, parent: unknown, ...rest: unknown[]) {
  const from = /^(react|react-dom|scheduler)(\/|$)/.test(id) ? packageModule : parent;
  return resolveFilename.call(this, id, from, ...rest);
};

// Ensure TextEncoder/TextDecoder are available
global.TextEncoder = TextEncoder;
global.TextDecoder = TextDecoder as any;

// Enable manual mock for react-native from __mocks__/react-native.ts
vi.mock('react-native');
