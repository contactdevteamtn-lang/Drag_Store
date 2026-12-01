import { createFileRoute } from "@tanstack/react-router";
import { ProductsPage } from "@/features/products/ProductsPage";

export const Route = createFileRoute("/_store/products")({
  head: () => ({
    meta: [
      { title: "Produits & Stock — DragStore Pro" },
      {
        name: "description",
        content: "Catalogue produits, codes-barres EAN-13, prix, TVA et alertes de stock.",
      },
    ],
  }),
  component: ProductsPage,
});
