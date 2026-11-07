import { useEffect, useState } from "react";
import { api, type ImageInfo } from "../../lib/api/api";
import { useDebouncedValue } from "../../lib/hooks/useDebouncedValue";

export type ImageInfoState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "ok"; info: ImageInfo }
  | { status: "error"; error: string };

export function useImageInfo(image: string): ImageInfoState {
  const debounced = useDebouncedValue(image.trim(), 500);
  const [state, setState] = useState<ImageInfoState>({ status: "idle" });

  useEffect(() => {
    if (!debounced) {
      setState({ status: "idle" });
      return;
    }
    const ctrl = new AbortController();
    setState({ status: "loading" });
    api
      .imageInfo(debounced, ctrl.signal)
      .then((info) => setState({ status: "ok", info }))
      .catch((err: Error) => {
        if (!ctrl.signal.aborted) setState({ status: "error", error: err.message });
      });
    return () => ctrl.abort();
  }, [debounced]);

  return image.trim() !== debounced ? { status: "loading" } : state;
}
