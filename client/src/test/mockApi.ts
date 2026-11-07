import { vi } from "vitest";

export async function mockApiModule(importOriginal: () => Promise<unknown>) {
  const mod = (await importOriginal()) as typeof import("../lib/api/api");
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
      session: vi.fn(),
      login: vi.fn(),
      logout: vi.fn(),
    },
  };
}
