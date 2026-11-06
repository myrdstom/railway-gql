// Resolves which Railway environment containers live in.

import { railwayConfig } from "../config.js";
import { HttpError } from "../lib/errors.js";
import { gql } from "../lib/graphql.js";

let primaryEnvironmentId: string | undefined;

/** RAILWAY_ENVIRONMENT_ID if set, otherwise the project's primary environment (cached). */
export async function environmentId(): Promise<string> {
  const { projectId, environmentId } = railwayConfig();
  if (environmentId) return environmentId;
  if (primaryEnvironmentId) return primaryEnvironmentId;

  const data = await gql<{ project: { primaryEnvironmentId: string | null } }>(
    `query ($id: String!) { project(id: $id) { primaryEnvironmentId } }`,
    { id: projectId },
  );
  if (!data.project.primaryEnvironmentId) {
    throw new HttpError(500, "Project has no primary environment; set RAILWAY_ENVIRONMENT_ID");
  }
  primaryEnvironmentId = data.project.primaryEnvironmentId;
  return primaryEnvironmentId;
}

/** For tests. */
export function resetEnvironmentCache() {
  primaryEnvironmentId = undefined;
}
