import { create } from "zustand";
import { api, setUnauthorizedHandler, type LoginTarget } from "@/lib/api";
import { queryClient } from "@/lib/query-client";
import type { SessionUser } from "@/lib/types";

export type { SessionUser };

/**
 * The session lives in an httpOnly cookie owned by the server. This store only mirrors
 * `/api/auth/me` for rendering: it is deliberately NOT persisted, and editing it in DevTools
 * grants nothing because every API call is authorised server-side.
 */
interface SessionState {
  user: SessionUser | null;
  status: "unknown" | "ready";
  bootstrap: () => Promise<void>;
  login: (who: LoginTarget, secret: string) => Promise<SessionUser>;
  logout: () => Promise<void>;
  clear: () => void;
}

export const useSession = create<SessionState>()((set) => ({
  user: null,
  status: "unknown",
  bootstrap: async () => {
    try {
      set({ user: (await api.auth.me()) ?? null, status: "ready" });
    } catch {
      set({ user: null, status: "ready" });
    }
  },
  login: async (who, secret) => {
    const user = await api.auth.login(who, secret);
    queryClient.clear(); // never show data cached for a previous user of this till
    set({ user, status: "ready" });
    return user;
  },
  logout: async () => {
    try {
      await api.auth.logout();
    } finally {
      set({ user: null });
      queryClient.clear();
    }
  },
  clear: () => {
    set({ user: null });
    queryClient.clear();
  },
}));

setUnauthorizedHandler(() => useSession.getState().clear());

export const useIsAdmin = () => useSession((s) => s.user?.role === "admin");
