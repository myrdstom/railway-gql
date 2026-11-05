// Spin containers up and down. A "container" is a Railway service created from a Docker image.

import { NAME_PREFIX, railwayConfig } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { gql } from "../lib/graphql.js";
import type { Container, DeploymentStatus, Usage } from "../types.js";
import { environmentId } from "./environment.js";
import { imageSizeOrNull } from "./registry.js";
import { fetchUsage } from "./usage.js";

interface InstanceNode {
  serviceId: string;
  serviceName: string;
  createdAt: string;
  source: { image: string | null } | null;
  latestDeployment: { id: string; status: DeploymentStatus; staticUrl: string | null } | null;
  domains: { serviceDomains: { domain: string }[] };
}

const INSTANCE_FIELDS = `
  serviceId
  serviceName
  createdAt
  source { image }
  latestDeployment { id status staticUrl }
  domains { serviceDomains { domain } }
`;

type BaseContainer = Omit<Container, "imageSizeBytes" | "usage">;

function toContainer(n: InstanceNode): BaseContainer {
  const domain = n.domains.serviceDomains[0]?.domain ?? n.latestDeployment?.staticUrl ?? null;
  return {
    id: n.serviceId,
    name: n.serviceName,
    image: n.source?.image ?? null,
    createdAt: n.createdAt,
    status: n.latestDeployment?.status ?? null,
    url: domain ? `https://${domain}` : null,
  };
}

function enrich(base: BaseContainer[], usage: Map<string, Usage>): Promise<Container[]> {
  return Promise.all(
    base.map(async (c) => ({
      ...c,
      imageSizeBytes: await imageSizeOrNull(c.image),
      usage: usage.get(c.id) ?? null,
    })),
  );
}

const isOwned = (name: string) => name.startsWith(NAME_PREFIX);

/** All containers in the environment that this app created, newest first, with usage. */
export async function listContainers(): Promise<Container[]> {
  const envId = await environmentId();
  const [data, usage] = await Promise.all([
    gql<{ environment: { serviceInstances: { edges: { node: InstanceNode }[] } } }>(
      `query ($id: String!) {
        environment(id: $id) { serviceInstances { edges { node { ${INSTANCE_FIELDS} } } } }
      }`,
      { id: envId },
    ),
    fetchUsage(envId),
  ]);

  const base = data.environment.serviceInstances.edges
    .map((e) => toContainer(e.node))
    .filter((c) => isOwned(c.name))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return enrich(base, usage);
}

export async function getContainer(serviceId: string): Promise<Container> {
  const envId = await environmentId();
  const [data, usage] = await Promise.all([
    gql<{ serviceInstance: InstanceNode }>(
      `query ($serviceId: String!, $environmentId: String!) {
        serviceInstance(serviceId: $serviceId, environmentId: $environmentId) { ${INSTANCE_FIELDS} }
      }`,
      { serviceId, environmentId: envId },
    ),
    fetchUsage(envId, serviceId),
  ]);
  const [container] = await enrich([toContainer(data.serviceInstance)], usage);
  return container;
}

/**
 * Spin up: create a service from a Docker image; Railway deploys it automatically.
 * With a `port`, a public *.up.railway.app domain is attached that routes to it.
 */
export async function createContainer(opts: { name: string; image: string; port?: number }): Promise<Container> {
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
      await gql(
        `mutation ($input: ServiceDomainCreateInput!) { serviceDomainCreate(input: $input) { domain } }`,
        { input: { serviceId, environmentId: envId, targetPort: opts.port } },
      );
    } catch (err) {
      // The container still runs without a public URL; don't fail the spin-up.
      console.warn(`Domain creation failed for ${serviceId}:`, (err as Error).message);
    }
  }

  return getContainer(serviceId);
}

/** Spin down: delete the service and, with it, every deployment. */
export async function deleteContainer(serviceId: string): Promise<void> {
  const envId = await environmentId();
  const { serviceInstance } = await gql<{ serviceInstance: { serviceName: string } }>(
    `query ($serviceId: String!, $environmentId: String!) {
      serviceInstance(serviceId: $serviceId, environmentId: $environmentId) { serviceName }
    }`,
    { serviceId, environmentId: envId },
  );
  if (!isOwned(serviceInstance.serviceName)) {
    throw new HttpError(403, "Refusing to delete a service this app did not create");
  }
  await gql(`mutation ($id: String!) { serviceDelete(id: $id) }`, { id: serviceId });
}
