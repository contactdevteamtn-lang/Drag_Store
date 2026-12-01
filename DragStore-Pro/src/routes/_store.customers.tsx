import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { CustomersPage } from "@/features/customers/CustomersPage";

export const Route = createFileRoute("/_store/customers")({
  validateSearch: z.object({ id: z.coerce.number().int().positive().optional() }),
  head: () => ({
    meta: [
      { title: "Clients & crédits — DragStore Pro" },
      {
        name: "description",
        content: "Comptes clients, ventes à crédit, règlements et retards de paiement.",
      },
    ],
  }),
  component: CustomersPage,
});
