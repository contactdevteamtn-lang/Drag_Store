import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { LoginPage } from "@/features/auth/LoginPage";
import { PhoneScannerPage } from "@/features/scanner/PhoneScannerPage";
import { useSession } from "@/store/session";

export const Route = createFileRoute("/scanner")({
  validateSearch: z.object({
    code: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  }),
  head: () => ({
    meta: [
      { title: "Scanner téléphone — DragStore Pro" },
      {
        name: "description",
        content: "Utilisez ce téléphone comme lecteur de codes-barres pour une caisse.",
      },
    ],
  }),
  component: ScannerRoute,
});

function ScannerRoute() {
  const user = useSession((s) => s.user);
  const { code } = Route.useSearch();
  // The phone signs in like any till user, then stays on this page.
  if (!user) return <LoginPage stay />;
  return <PhoneScannerPage initialCode={code} />;
}
