"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export type Role = "owner" | "editor" | "helper";
export const ROLE_LABEL: Record<Role, string> = { owner: "Dono", editor: "Editor", helper: "Ajudante" };

export type Workspace = { id: number; name: string; role: Role; owner_name: string; mine: boolean; copies: number };
export type Me = {
  user: { id: number; name: string; email: string; is_admin: boolean };
  current: { id: number; name: string; owner_id: number; owner_name: string; role: Role; mine: boolean };
  permissions: { edit_any_card: boolean; manage_locations: boolean; manage_team: boolean };
  workspaces: Workspace[];
};

export const PUBLIC_PATHS = ["/login", "/cadastro", "/convite", "/esqueci", "/redefinir"];
export const isPublic = (path: string) => PUBLIC_PATHS.some((p) => path === p || path.startsWith(p + "/"));

const MeCtx = createContext<{ me: Me | null; reload: () => void }>({ me: null, reload: () => {} });

export function MeProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [me, setMe] = useState<Me | null>(null);
  const pub = isPublic(path);

  const reload = useCallback(() => {
    fetch("/api/auth/me")
      .then(async (r) => {
        if (r.status === 401) {
          window.location.replace(`/login?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        if (r.ok) setMe(await r.json());
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!pub) reload();
  }, [pub, reload]);

  return <MeCtx.Provider value={{ me: pub ? null : me, reload }}>{children}</MeCtx.Provider>;
}

export const useMe = () => useContext(MeCtx);

export async function switchWorkspace(id: number) {
  await fetch("/api/auth/switch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ workspace_id: id }) });
  window.location.href = "/";
}

export async function logout(then = "/login") {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = then.startsWith("/") ? then : "/login";
}
