// Public *.up.railway.app domains: which container port the URL routes to.

import { gql } from "../lib/graphql.js";
import { environmentId } from "./environment.js";
import { fetchOwnedInstance } from "./instances.js";

export async function createDomain(serviceId: string, envId: string, port: number): Promise<string> {
  const data = await gql<{ serviceDomainCreate: { domain: string } }>(
    `mutation ($input: ServiceDomainCreateInput!) { serviceDomainCreate(input: $input) { domain } }`,
    { input: { serviceId, environmentId: envId, targetPort: port } },
  );
  return data.serviceDomainCreate.domain;
}

/**
 * Points the container's public URL at `port`, creating a domain if it has none.
 * Fixes the classic "URL returns 502" case where the port doesn't match what the app listens on.
 */
export async function setPublicPort(serviceId: string, port: number): Promise<void> {
  const envId = await environmentId();
  const instance = await fetchOwnedInstance(serviceId, envId);
  const domain = instance.domains.serviceDomains[0];

  if (!domain) {
    await createDomain(serviceId, envId, port);
    return;
  }
  await gql(
    `mutation ($input: ServiceDomainUpdateInput!) { serviceDomainUpdate(input: $input) }`,
    {
      input: {
        serviceDomainId: domain.id,
        serviceId,
        environmentId: envId,
        domain: domain.domain,
        targetPort: port,
      },
    },
  );
}
