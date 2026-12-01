import { createFileRoute } from "@tanstack/react-router";
import { InvoicesPage } from "@/features/invoices/InvoicesPage";

export const Route = createFileRoute("/_store/invoices")({
  head: () => ({
    meta: [
      { title: "Factures & Ventes — DragStore Pro" },
      {
        name: "description",
        content: "Historique des factures, réimpression A4 ou ticket 80 mm et annulations.",
      },
    ],
  }),
  component: InvoicesPage,
});
