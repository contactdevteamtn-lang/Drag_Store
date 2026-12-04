import type { ReactNode } from "react";
import { Check, Monitor, Moon, Palette as PaletteIcon, Sun } from "lucide-react";
import { Panel } from "@/components/app/PageHeader";
import { useFormat } from "@/hooks/useFormat";
import { PALETTES, resolveHues, type RadiusChoice } from "@/lib/appearance";
import { useUi } from "@/store/ui";
import { cn } from "@/lib/utils";

function Option({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-1 items-center justify-center gap-2 rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition-colors",
        active ? "border-primary bg-primary-soft text-primary" : "border-border hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function Swatch({ brand, accent }: { brand: number; accent: number }) {
  return (
    <span className="flex h-9 w-full overflow-hidden rounded-lg">
      <span className="flex-[3]" style={{ background: `oklch(0.47 0.17 ${brand})` }} />
      <span className="flex-1" style={{ background: `oklch(0.235 0.05 ${brand})` }} />
      <span className="flex-1" style={{ background: `oklch(0.79 0.15 ${accent})` }} />
    </span>
  );
}

/** Theme, colours and corner style for this device (saved in the browser). */
export function AppearancePanel() {
  const { t, lang } = useFormat();
  const ui = useUi();
  const hues = resolveHues(ui);

  return (
    <Panel title={t("settings.appearance")} subtitle={t("settings.appearanceSub")}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <div>
            <div className="mb-2 text-xs font-medium text-muted-foreground">
              {t("common.theme")}
            </div>
            <div className="flex gap-2">
              <Option active={ui.theme === "light"} onClick={() => ui.setTheme("light")}>
                <Sun className="size-4" /> {t("common.light")}
              </Option>
              <Option active={ui.theme === "dark"} onClick={() => ui.setTheme("dark")}>
                <Moon className="size-4" /> {t("common.dark")}
              </Option>
              <Option active={ui.theme === "system"} onClick={() => ui.setTheme("system")}>
                <Monitor className="size-4" /> {t("settings.system")}
              </Option>
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-medium text-muted-foreground">
              {t("common.language")}
            </div>
            <div className="flex gap-2">
              <Option active={ui.lang === "fr"} onClick={() => ui.setLang("fr")}>
                Français
              </Option>
              <Option active={ui.lang === "ar"} onClick={() => ui.setLang("ar")}>
                العربية
              </Option>
            </div>
          </div>
          <div>
            <div className="mb-2 text-xs font-medium text-muted-foreground">
              {t("settings.corners")}
            </div>
            <div className="flex gap-2">
              {(["sm", "md", "lg"] as RadiusChoice[]).map((r) => (
                <Option key={r} active={ui.radius === r} onClick={() => ui.setRadius(r)}>
                  <span
                    className={cn(
                      "size-4 border-2 border-current",
                      r === "sm" ? "rounded-sm" : r === "md" ? "rounded-md" : "rounded-lg",
                    )}
                  />
                  {t(`settings.radius.${r}`)}
                </Option>
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <PaletteIcon className="size-3.5" /> {t("settings.colors")}
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => ui.setPalette(p.id)}
                className={cn(
                  "relative space-y-1.5 rounded-xl border-2 p-2 text-start text-xs font-medium transition-colors",
                  ui.palette === p.id ? "border-primary" : "border-border hover:bg-muted",
                )}
              >
                <Swatch brand={p.brand} accent={p.accent} />
                {p.name[lang]}
                {ui.palette === p.id && (
                  <Check className="absolute end-1.5 top-1.5 size-4 rounded-full bg-card p-0.5 text-primary" />
                )}
              </button>
            ))}
          </div>
          <div
            className={cn(
              "mt-3 space-y-3 rounded-xl border-2 p-3",
              ui.palette === "custom" ? "border-primary" : "border-border",
            )}
          >
            <div className="flex items-center justify-between text-xs font-semibold">
              {t("settings.customColors")}
              <span className="w-24">
                <Swatch brand={hues.brand} accent={hues.accent} />
              </span>
            </div>
            <HueSlider
              label={t("settings.mainColor")}
              value={hues.brand}
              onChange={(v) => ui.setCustomHues({ brandHue: v, accentHue: hues.accent })}
              lightness={0.5}
            />
            <HueSlider
              label={t("settings.accentColor")}
              value={hues.accent}
              onChange={(v) => ui.setCustomHues({ brandHue: hues.brand, accentHue: v })}
              lightness={0.79}
            />
          </div>
        </div>
      </div>
    </Panel>
  );
}

const RAINBOW = Array.from({ length: 13 }, (_, i) => i * 30);

function HueSlider({
  label,
  value,
  onChange,
  lightness,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  lightness: number;
}) {
  return (
    <label className="block text-xs text-muted-foreground">
      {label}
      <input
        type="range"
        min={0}
        max={360}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 h-3 w-full cursor-pointer appearance-none rounded-full"
        style={{
          background: `linear-gradient(to right, ${RAINBOW.map((h) => `oklch(${lightness} 0.15 ${h})`).join(", ")})`,
          accentColor: `oklch(${lightness} 0.15 ${value})`,
        }}
      />
    </label>
  );
}
