import { Navigate, Outlet, createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/app/AppShell";
import { useSession } from "@/store/session";

export const Route = createFileRoute("/_store")({
  component: StoreLayout,
});

function StoreLayout() {
  const user = useSession((s) => s.user);
  if (!user) return <Navigate to="/" />;
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  );
}
