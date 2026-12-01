import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { router } from "./router";
import { applyAppearance } from "./lib/appearance";
import { useUi } from "./store/ui";
import "./fonts";
import "./styles.css";

// Apply the saved theme/colours before the first paint (no flash of the default palette).
applyAppearance(useUi.getState());

const el = document.getElementById("root");
if (!el) throw new Error("#root element missing");

createRoot(el).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
