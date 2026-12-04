import { createFileRoute } from "@tanstack/react-router";
import { POSPage } from "@/features/pos/POSPage";

export const Route = createFileRoute("/_store/pos")({
  head: () => ({
    meta: [
      { title: "Caisse — DragStore Pro" },
      {
        name: "description",
        content: "Caisse enregistreuse avec scan douchette ou caméra, remises et ticket 80 mm.",
      },
    ],
  }),
  component: POSPage,
});
