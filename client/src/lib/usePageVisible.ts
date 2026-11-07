import { useEffect, useState } from "react";

const isVisible = () => typeof document === "undefined" || document.visibilityState !== "hidden";

/** False while the browser tab is hidden, so polling can pause and save API quota. */
export function usePageVisible(): boolean {
  const [visible, setVisible] = useState(isVisible);
  useEffect(() => {
    const onChange = () => setVisible(isVisible());
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  return visible;
}
