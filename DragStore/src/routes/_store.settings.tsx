import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/features/settings/SettingsPage";

export const Route = createFileRoute("/_store/settings")({
  head: () => ({
    meta: [
      { title: "Paramètres — DragStore Pro" },
      {
        name: "description",
        content: "Informations du magasin, utilisateurs, thème, langue et mode démo.",
      },
    ],
  }),
  component: SettingsPage,
});
