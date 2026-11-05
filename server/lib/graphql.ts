// Minimal client for Railway's public GraphQL API.
// Docs: https://docs.railway.com/integrations/api/graphql-overview

import { RAILWAY_API_URL, railwayConfig } from "../config.js";
import { HttpError } from "./errors.js";

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

export async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const { token } = railwayConfig();
  const res = await fetch(RAILWAY_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  const body = (await res.json().catch(() => null)) as GraphQLResponse<T> | null;

  if (body?.errors?.length) {
    throw new HttpError(502, body.errors.map((e) => e.message).join("; "));
  }
  if (!res.ok || !body?.data) {
    throw new HttpError(502, `Railway API responded ${res.status}`);
  }
  return body.data;
}
