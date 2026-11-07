// Spin containers up and down. A "container" is a Railway service created from a Docker image.

import { LIST_CACHE_MS, guardrails, railwayConfig } from "../../config.js";
import { cached } from "../../lib/cache/cache.js";
import { HttpError } from "../../lib/errors/errors.js";
import { gql } from "../../lib/graphql/graphql.js";
import type { Container, Usage } from "../../types.js";
import { createDomain } from "../domains/domains.js";
import { environmentId } from "../environment/environment.js";
import { noteExpiry } from "../expirySchedule/expirySchedule.js";
import {
  INSTANCE_FIELDS,
  assertOwned,
  fetchInstance,
  fetchInstances,
  fetchOwnedInstance,
  isOwned,
  type InstanceNode,
} from "../instances/instances.js";
import { imageSizeOrNull } from "../registry/registry.js";
import {
  USAGE_VARIABLES,
  VOLUMES_FIELD,
  metricsField,
  parseUsage,
  usageVariables,
  type MetricRow,
  type VolumeEdges,
} from "../usage/usage.js";

// Instances and their usage in ONE request: the main lever on the API rate limit.
const LIST_QUERY = `
  query ($environmentId: String!, ${USAGE_VARIABLES}) {
    environment(id: $environmentId) {
      serviceInstances { edges { node { ${INSTANCE_FIELDS} } } }
      ${VOLUMES_FIELD}
    }
    ${metricsField()}
  }
`;

const ONE_QUERY = `
  query ($serviceId: String!, $environmentId: String!, ${USAGE_VARIABLES}) {
    serviceInstance(serviceId: $serviceId, environmentId: $environmentId) { ${INSTANCE_FIELDS} }
    environment(id: $environmentId) { ${VOLUMES_FIELD} }
    ${metricsField(true)}
  }
`;

interface ListData {
  environment: { serviceInstances: { edges: { node: InstanceNode }[] }; volumeInstances: VolumeEdges };
  metrics: MetricRow[];
}

interface OneData {
  serviceInstance: InstanceNode | null;
  environment: { volumeInstances: VolumeEdges };
  metrics: MetricRow[];
}

type WithUsage<T> = { value: T; usage: Map<string, Usage> };

/**
 * Runs the combined query; if Railway rejects it (e.g. metrics unavailable for this account),
 * falls back to the instances alone so the list still works, just without usage.
 */
async function withUsageFallback<T>(full: () => Promise<WithUsage<T>>, bare: () => Promise<T>): Promise<WithUsage<T>> {
  try {
    return await full();
  } catch (err) {
    if (!(err instanceof HttpError) || err.status !== 502) throw err;
    console.warn("Query with usage failed, retrying without usage:", err.message);
    return { value: await bare(), usage: new Map() };
  }
}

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

async function enrich(nodes: InstanceNode[], usage: Map<string, Usage>): Promise<Container[]> {
  const containers = await Promise.all(
    nodes.map(async (n) => toContainer(n, usage.get(n.serviceId) ?? null, await imageSizeOrNull(n.source?.image ?? null))),
  );
  for (const c of containers) noteExpiry(c.expiresAt);
  return containers;
}

async function loadContainers(): Promise<Container[]> {
  const envId = await environmentId();
  const { value: nodes, usage } = await withUsageFallback(
    async () => {
      const data = await gql<ListData>(LIST_QUERY, { environmentId: envId, ...usageVariables() });
      return {
        value: data.environment.serviceInstances.edges.map((e) => e.node),
        usage: parseUsage(data.metrics, data.environment.volumeInstances),
      };
    },
    () => fetchInstances(envId),
  );
  const owned = nodes
    .filter((n) => isOwned(n.serviceName))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return enrich(owned, usage);
}

// One shared list for every tab/request for a few seconds.
const listCache = cached(LIST_CACHE_MS, loadContainers);

/** Call after any write so the next list reflects it. */
export function invalidateContainers() {
  listCache.clear();
}

/** All containers in the environment that this app created, newest first, with usage. */
export function listContainers(): Promise<Container[]> {
  return listCache("all");
}

/** One container this app created, with usage. 404 if it's gone, 403 if it isn't ours. */
export async function getContainer(serviceId: string): Promise<Container> {
  const envId = await environmentId();
  const { value: node, usage } = await withUsageFallback(
    async () => {
      const data = await gql<OneData>(ONE_QUERY, { serviceId, environmentId: envId, ...usageVariables() });
      if (!data.serviceInstance) throw new HttpError(404, "Container not found (it may have been deleted)");
      return { value: data.serviceInstance, usage: parseUsage(data.metrics, data.environment.volumeInstances) };
    },
    // An unknown id also lands here (Railway rejects the whole query); fetchInstance turns it into 404.
    () => fetchInstance(serviceId, envId),
  );
  const [container] = await enrich([assertOwned(node)], usage);
  return container;
}

// Creates run one at a time, so two simultaneous requests can't both pass the cap check.
let createQueue: Promise<unknown> = Promise.resolve();

/**
 * Spin up: create a service from a Docker image; Railway deploys it automatically.
 * With a `port`, a public *.up.railway.app domain is attached that routes to it.
 * Refuses (409) once the container cap is reached.
 */
export function createContainer(opts: { name: string; image: string; port?: number }): Promise<Container> {
  const run = createQueue.then(() => createNow(opts));
  createQueue = run.catch(() => {});
  return run;
}

async function createNow(opts: { name: string; image: string; port?: number }): Promise<Container> {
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
