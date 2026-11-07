import { describe, expect, it } from "vitest";
import { parseImageRef } from "./imageRef.js";

describe("parseImageRef", () => {
  it.each([
    ["nginx", "registry-1.docker.io", "library/nginx", "latest"],
    ["nginx:alpine", "registry-1.docker.io", "library/nginx", "alpine"],
    ["traefik/whoami", "registry-1.docker.io", "traefik/whoami", "latest"],
    ["docker.io/library/redis:7", "registry-1.docker.io", "library/redis", "7"],
    ["ghcr.io/owner/app:1.2.3", "ghcr.io", "owner/app", "1.2.3"],
    ["quay.io/prometheus/prometheus", "quay.io", "prometheus/prometheus", "latest"],
    ["registry.gitlab.com/group/sub/img:v1", "registry.gitlab.com", "group/sub/img", "v1"],
    ["localhost:5000/img:dev", "localhost:5000", "img", "dev"],
    ["localhost/img", "localhost", "img", "latest"],
  ])("parses %s", (image, registry, repository, reference) => {
    expect(parseImageRef(image)).toEqual({ registry, repository, reference });
  });

  it("keeps a digest as the reference", () => {
    expect(parseImageRef("nginx@sha256:abc123")).toEqual({
      registry: "registry-1.docker.io",
      repository: "library/nginx",
      reference: "sha256:abc123",
    });
  });

  it("doesn't mistake a namespace for a registry host", () => {
    expect(parseImageRef("mendhak/http-https-echo").registry).toBe("registry-1.docker.io");
  });
});
