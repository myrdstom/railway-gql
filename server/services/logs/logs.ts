import { gql } from "../../lib/graphql/graphql.js";
import type { LogLine } from "../../types.js";
import { environmentId } from "../environment/environment.js";
import { fetchOwnedInstance } from "../instances/instances.js";

export const LOG_LIMIT = 100;

export async function getLogs(serviceId: string): Promise<LogLine[]> {
  const envId = await environmentId();
  const instance = await fetchOwnedInstance(serviceId, envId);
  const deploymentId = instance.latestDeployment?.id;
  if (!deploymentId) return [];

  const data = await gql<{ deploymentLogs: { timestamp: string; message: string; severity: string | null }[] }>(
    `query ($deploymentId: String!, $limit: Int) {
      deploymentLogs(deploymentId: $deploymentId, limit: $limit) { timestamp message severity }
    }`,
    { deploymentId, limit: LOG_LIMIT },
  );
  return data.deploymentLogs
    .map(({ timestamp, message, severity }) => ({ timestamp, message, severity }))
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))
    .slice(-LOG_LIMIT);
}
