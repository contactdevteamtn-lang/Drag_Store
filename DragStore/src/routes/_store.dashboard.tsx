import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { RequireAdmin } from "@/components/app/RequireAdmin";

export const Route = createFileRoute("/_store/dashboard")({
  head: () => ({
    meta: [
      { title: "Tableau de bord — DragStore Pro" },
      {
        name: "description",
        content: "Chiffre d'affaires, panier moyen, bénéfice et alertes de stock en temps réel.",
      },
    ],
  }),
  component: () => (
    <RequireAdmin>
      <DashboardPage />
    </RequireAdmin>
  ),
});
