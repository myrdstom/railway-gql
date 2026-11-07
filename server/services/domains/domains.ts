import { gql } from "../../lib/graphql/graphql.js";
import { environmentId } from "../environment/environment.js";
import { fetchOwnedInstance } from "../instances/instances.js";

export async function createDomain(serviceId: string, envId: string, port: number): Promise<string> {
  const data = await gql<{ serviceDomainCreate: { domain: string } }>(
    `mutation ($input: ServiceDomainCreateInput!) { serviceDomainCreate(input: $input) { domain } }`,
    { input: { serviceId, environmentId: envId, targetPort: port } },
  );
  return data.serviceDomainCreate.domain;
}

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
