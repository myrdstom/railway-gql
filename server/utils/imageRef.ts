// Parses Docker image references like `nginx:alpine`, `ghcr.io/owner/app:1.2`
// or `quay.io/org/img@sha256:...` into registry / repository / reference.

export interface ImageRef {
  registry: string;
  repository: string;
  /** Tag or digest. */
  reference: string;
}

const DOCKER_HUB = "registry-1.docker.io";

export function parseImageRef(image: string): ImageRef {
  let rest = image;
  let registry = DOCKER_HUB;

  // The first path segment is a registry host if it has a dot or port, or is localhost.
  const first = rest.split("/")[0];
  if (rest.includes("/") && (first.includes(".") || first.includes(":") || first === "localhost")) {
    registry = first === "docker.io" ? DOCKER_HUB : first;
    rest = rest.slice(first.length + 1);
  }

  let reference = "latest";
  const at = rest.indexOf("@");
  if (at !== -1) {
    reference = rest.slice(at + 1);
    rest = rest.slice(0, at);
  } else {
    const colon = rest.lastIndexOf(":");
    if (colon !== -1) {
      reference = rest.slice(colon + 1);
      rest = rest.slice(0, colon);
    }
  }

  // Official Docker Hub images live under `library/`.
  if (registry === DOCKER_HUB && !rest.includes("/")) rest = `library/${rest}`;
  return { registry, repository: rest, reference };
}
