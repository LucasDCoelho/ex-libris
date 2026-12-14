"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, buildTree, type Loc } from "@/lib/client";

export function useLocations() {
  const [locs, setLocs] = useState<Loc[]>([]);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(
    () => api<{ locations: Loc[] }>("/api/locations").then((d) => {
      setLocs(d.locations);
      setLoaded(true);
    }),
    [],
  );
  useEffect(() => {
    reload();
  }, [reload]);
  const tree = useMemo(() => buildTree(locs), [locs]);
  return { locs, loaded, ...tree, reload };
}
