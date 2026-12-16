import { useEffect } from "react";

export function useDocumentTitle(parts: Array<string | null | undefined>) {
  const key = parts.filter(Boolean).join(" | ");
  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    const base = "bitmagnet-ng";
    document.title = key ? `${key} | ${base}` : base;
  }, [key]);
}
