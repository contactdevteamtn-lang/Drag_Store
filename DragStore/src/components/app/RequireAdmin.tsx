import type { ReactNode } from "react";
import { Navigate } from "@tanstack/react-router";
import { useIsAdmin } from "@/store/session";

export function RequireAdmin({ children }: { children: ReactNode }) {
  const isAdmin = useIsAdmin();
  if (!isAdmin) return <Navigate to="/pos" />;
  return <>{children}</>;
}
