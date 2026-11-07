import { NAME_PREFIX } from "../../config.js";
import { HttpError } from "../../lib/errors/errors.js";
import { gql } from "../../lib/graphql/graphql.js";
import type { DeploymentStatus } from "../../types.js";

export interface InstanceNode {
  serviceId: string;
  serviceName: string;
  createdAt: string;
  source: { image: string | null } | null;
  latestDeployment: { id: string; status: DeploymentStatus; staticUrl: string | null } | null;
  domains: { serviceDomains: { id: string; domain: string; targetPort: number | null }[] };
}

export const INSTANCE_FIELDS = `
  serviceId
  serviceName
  createdAt
  source { image }
  latestDeployment { id status staticUrl }
  domains { serviceDomains { id domain targetPort } }
`;

export const isOwned = (name: string) => name.startsWith(NAME_PREFIX);

export function assertOwned(instance: InstanceNode): InstanceNode {
  if (!isOwned(instance.serviceName)) {
    throw new HttpError(403, "Refusing to touch a service this app did not create");
  }
  return instance;
}

export function asNotFound(err: unknown): unknown {
  if (err instanceof HttpError && err.status === 502 && /not authorized|not found/i.test(err.message)) {
    return new HttpError(404, "Container not found (it may have been deleted)");
  }
  return err;
}

export async function fetchInstances(environmentId: string): Promise<InstanceNode[]> {
  const data = await gql<{ environment: { serviceInstances: { edges: { node: InstanceNode }[] } } }>(
    `query ($id: String!) {
      environment(id: $id) { serviceInstances { edges { node { ${INSTANCE_FIELDS} } } } }
    }`,
    { id: environmentId },
  );
  return data.environment.serviceInstances.edges.map((e) => e.node);
}

export async function fetchInstance(serviceId: string, environmentId: string): Promise<InstanceNode> {
  try {
    const data = await gql<{ serviceInstance: InstanceNode | null }>(
      `query ($serviceId: String!, $environmentId: String!) {
        serviceInstance(serviceId: $serviceId, environmentId: $environmentId) { ${INSTANCE_FIELDS} }
      }`,
      { serviceId, environmentId },
    );
    if (!data.serviceInstance) throw new HttpError(404, "Container not found (it may have been deleted)");
    return data.serviceInstance;
  } catch (err) {
    throw asNotFound(err);
  }
}

export async function fetchOwnedInstance(serviceId: string, environmentId: string): Promise<InstanceNode> {
  return assertOwned(await fetchInstance(serviceId, environmentId));
}
