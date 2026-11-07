import { Alert, AlertTitle } from "@mui/material";
import { formatDuration } from "../../lib/format/format";
import { useNow } from "../../lib/hooks/useNow";

export function RateLimitBanner({ until }: { until: number | null }) {
  const now = useNow(1000);
  if (until === null || until <= now) return null;

  return (
    <Alert severity="warning">
      <AlertTitle>Railway API limit reached</AlertTitle>
      Refreshing is paused for {formatDuration(until - now)} so we don't waste more requests. Railway allows
      100 API requests per hour on Free and 1,000 on Hobby.
    </Alert>
  );
}
