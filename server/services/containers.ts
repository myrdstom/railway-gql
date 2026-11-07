// Spin containers up and down. A "container" is a Railway service created from a Docker image.

import { LIST_CACHE_MS, guardrails, railwayConfig } from "../config.js";
import { cached } from "../lib/cache.js";
import { HttpError } from "../lib/errors.js";
import { gql } from "../lib/graphql.js";
import type { Container, Usage } from "../types.js";
import { createDomain } from "./domains.js";
import { environmentId } from "./environment.js";
import {
  fetchInstance,
  fetchInstances,
  fetchOwnedInstance,
  isOwned,
  type InstanceNode,
} from "./instances.js";
import { imageSizeOrNull } from "./registry.js";
import { cachedUsage } from "./usage.js";

export function expiresAt(createdAt: string, ttlMinutes: number): string | null {
  if (ttlMinutes <= 0) return null;
  return new Date(Date.parse(createdAt) + ttlMinutes * 60_000).toISOString();
}

export function toContainer(n: InstanceNode, usage: Usage | null, imageSizeBytes: number | null): Container {
  const domain = n.domains.serviceDomains[0];
  const host = domain?.domain ?? n.latestDeployment?.staticUrl ?? null;
  return {
    id: n.serviceId,
    name: n.serviceName,
    image: n.source?.image ?? null,
    imageSizeBytes,
    createdAt: n.createdAt,
    expiresAt: expiresAt(n.createdAt, guardrails().ttlMinutes),
    status: n.latestDeployment?.status ?? null,
    url: host ? `https://${host}` : null,
    port: domain?.targetPort ?? null,
    usage,
  };
}

function enrich(nodes: InstanceNode[], usage: Map<string, Usage>): Promise<Container[]> {
  return Promise.all(
    nodes.map(async (n) => toContainer(n, usage.get(n.serviceId) ?? null, await imageSizeOrNull(n.source?.image ?? null))),
  );
}

async function loadContainers(): Promise<Container[]> {
  const envId = await environmentId();
  const [nodes, usage] = await Promise.all([fetchInstances(envId), cachedUsage(envId)]);
  const owned = nodes
    .filter((n) => isOwned(n.serviceName))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return enrich(owned, usage);
}

// One shared list for every tab/request for a few seconds — the main rate-limit protection.
const listCache = cached(LIST_CACHE_MS, loadContainers);

/** Call after any write so the next list reflects it. */
export function invalidateContainers() {
  listCache.clear();
}

/** All containers in the environment that this app created, newest first, with usage. */
export function listContainers(): Promise<Container[]> {
  return listCache("all");
}

export async function getContainer(serviceId: string): Promise<Container> {
  const envId = await environmentId();
  const [node, usage] = await Promise.all([fetchInstance(serviceId, envId), cachedUsage(envId)]);
  const [container] = await enrich([node], usage);
  return container;
}

/**
 * Spin up: create a service from a Docker image; Railway deploys it automatically.
 * With a `port`, a public *.up.railway.app domain is attached that routes to it.
 * Refuses (409) once the container cap is reached.
 */
export async function createContainer(opts: { name: string; image: string; port?: number }): Promise<Container> {
  const { maxContainers } = guardrails();
  invalidateContainers();
  const existing = await listContainers();
  if (existing.length >= maxContainers) {
    throw new HttpError(
      409,
      `Limit reached: at most ${maxContainers} container${maxContainers === 1 ? "" : "s"} at a time. Spin one down first.`,
    );
  }

  const envId = await environmentId();
  const created = await gql<{ serviceCreate: { id: string } }>(
    `mutation ($input: ServiceCreateInput!) { serviceCreate(input: $input) { id } }`,
    {
      input: {
        projectId: railwayConfig().projectId,
        environmentId: envId,
        name: opts.name,
        source: { image: opts.image },
      },
    },
  );
  const serviceId = created.serviceCreate.id;

  if (opts.port) {
    try {
      await createDomain(serviceId, envId, opts.port);
    } catch (err) {
      // The container still runs without a public URL; don't fail the spin-up.
      console.warn(`Domain creation failed for ${serviceId}:`, (err as Error).message);
    }
  }

  invalidateContainers();
  return getContainer(serviceId);
}

/** Spin down: delete the service and, with it, every deployment. */
export async function deleteContainer(serviceId: string): Promise<void> {
  const envId = await environmentId();
  await fetchOwnedInstance(serviceId, envId);
  await gql(`mutation ($id: String!) { serviceDelete(id: $id) }`, { id: serviceId });
  invalidateContainers();
}
