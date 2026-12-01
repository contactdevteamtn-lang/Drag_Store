import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/features/auth/LoginPage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Connexion — DragStore Pro" },
      {
        name: "description",
        content: "Ouvrez la caisse DragStore Pro avec votre profil, code PIN ou mot de passe.",
      },
    ],
  }),
  component: LoginPage,
});
