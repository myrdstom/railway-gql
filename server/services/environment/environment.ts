import { railwayConfig } from "../../config.js";
import { HttpError } from "../../lib/errors/errors.js";
import { gql } from "../../lib/graphql/graphql.js";

let primaryEnvironmentId: string | undefined;

export async function environmentId(): Promise<string> {
  const { projectId, environmentId } = railwayConfig();
  if (environmentId) return environmentId;
  if (primaryEnvironmentId) return primaryEnvironmentId;

  const data = await gql<{ project: { primaryEnvironmentId: string | null } }>(
    `query ($id: String!) { project(id: $id) { primaryEnvironmentId } }`,
    { id: projectId },
  );
  if (!data.project.primaryEnvironmentId) {
    throw new HttpError(500, "Project has no primary environment; set SPINNER_ENVIRONMENT_ID");
  }
  primaryEnvironmentId = data.project.primaryEnvironmentId;
  return primaryEnvironmentId;
}

export function resetEnvironmentCache() {
  primaryEnvironmentId = undefined;
}
