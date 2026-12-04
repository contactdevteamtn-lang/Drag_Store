import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import { LoginPage } from "@/features/auth/LoginPage";
import { queryClient } from "@/lib/query-client";

function renderLogin() {
  return render(
    <QueryClientProvider client={queryClient}>
      <LoginPage />
    </QueryClientProvider>,
  );
}

const json = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

afterEach(() => {
  vi.unstubAllGlobals();
  queryClient.clear();
});

describe("LoginPage", () => {
  it("always shows the identifier / password form, even when the server is down", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Failed to fetch"))),
    );
    renderLogin();

    expect(screen.getByLabelText("Identifiant")).toBeInTheDocument();
    expect(screen.getByLabelText("Mot de passe ou code PIN")).toBeInTheDocument();
    // one quick retry (500 ms) happens before the error state
    expect(
      await screen.findByRole("button", { name: /Réessayer/ }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Serveur injoignable");
  });

  it("sends the username (normalised) and secret to /api/auth/login", async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.endsWith("/auth/profiles")) return json(200, []);
      if (url.endsWith("/auth/login")) {
        return json(401, {
          error: { code: "INVALID_CREDENTIALS", message: "Identifiants incorrects" },
        });
      }
      return json(404, {});
    });
    vi.stubGlobal("fetch", fetchMock);
    renderLogin();

    fireEvent.change(screen.getByLabelText("Identifiant"), { target: { value: "  Admin " } });
    fireEvent.change(screen.getByLabelText("Mot de passe ou code PIN"), {
      target: { value: "bad-pass" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Se connecter/ }));

    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent("Identifiants incorrects"),
    );
    const call = fetchMock.mock.calls.find(([u]) => String(u).endsWith("/auth/login"));
    expect(call?.[1]?.method).toBe("POST");
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ username: "admin", secret: "bad-pass" });
    // the password field is cleared after a failed attempt
    expect(screen.getByLabelText("Mot de passe ou code PIN")).toHaveValue("");
  });

  it("lists profiles for quick access when the server answers", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        json(200, [{ id: 2, displayName: "Vendeur 1 — Sami", role: "seller", hue: 158 }]),
      ),
    );
    renderLogin();
    expect(await screen.findByText("Vendeur 1 — Sami")).toBeInTheDocument();
    expect(screen.getByLabelText("Identifiant")).toBeInTheDocument();
  });
});
