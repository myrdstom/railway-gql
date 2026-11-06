import { vi } from "vitest";

/**
 * Factory for `vi.mock("<path>/lib/api", mockApiModule)`: keeps the real ApiError class and
 * replaces every endpoint with a vi.fn().
 */
export async function mockApiModule(importOriginal: () => Promise<unknown>) {
  const mod = (await importOriginal()) as typeof import("../lib/api");
  return {
    ...mod,
    api: {
      listContainers: vi.fn(),
      createContainer: vi.fn(),
      deleteContainer: vi.fn(),
      setPort: vi.fn(),
      logs: vi.fn(),
      imageInfo: vi.fn(),
      status: vi.fn(),
    },
  };
}
