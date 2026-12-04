"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

// Next preserves visited pages during client navigation. Reading window.location
// only in a state initializer misses links opened after the first visit.
export function useLinkedTaskSelection(clearUrlOnClose = true) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const url = params.toString();
  const linkedId = params.get("task");
  const [selection, setSelection] = useState({ url, id: linkedId });
  if (selection.url !== url) {
    setSelection({ url, id: linkedId });
  }
  const select = useCallback((id: string | null) => {
    setSelection({ url, id });
    if (!id && clearUrlOnClose && linkedId) {
      const next = new URLSearchParams(url);
      next.delete("task");
      router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false });
    }
  }, [clearUrlOnClose, linkedId, pathname, router, url]);
  return [selection.url === url ? selection.id : linkedId, select] as const;
}
