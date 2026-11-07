// Minimal client for Railway's public GraphQL API.
// Docs: https://docs.railway.com/integrations/api/graphql-overview

import { RAILWAY_API_URL, railwayConfig } from "../../config.js";
import { HttpError } from "../errors/errors.js";
import { blockedForSeconds, recordResponse } from "../rateLimit/rateLimit.js";

interface GraphQLResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

export const rateLimitedError = (seconds: number) =>
  new HttpError(429, `Railway API rate limit reached. Try again in ${seconds}s.`, seconds);

export async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  // Don't spend requests we know will be rejected.
  const blocked = blockedForSeconds();
  if (blocked > 0) throw rateLimitedError(blocked);

  const { token } = railwayConfig();
  const res = await fetch(RAILWAY_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ query, variables }),
  });

  const retryAfter = recordResponse(res);
  if (retryAfter !== null) throw rateLimitedError(retryAfter);

  const body = (await res.json().catch(() => null)) as GraphQLResponse<T> | null;

  if (body?.errors?.length) {
    throw new HttpError(502, body.errors.map((e) => e.message).join("; "));
  }
  if (!res.ok || !body?.data) {
    throw new HttpError(502, `Railway API responded ${res.status}`);
  }
  return body.data;
}
