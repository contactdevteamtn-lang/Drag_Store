import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/app/PageHeader";
import { StoreIllustration } from "@/components/app/StoreIllustration";
import { useFormat } from "@/hooks/useFormat";
import { qk, useBranding } from "@/hooks/useStoreData";
import { api } from "@/lib/api";
import { imageFileToDataUrl } from "@/lib/image";

/** Admin: picture shown on the login screen of every till (stored in the database). */
export function LoginImagePanel() {
  const { t } = useFormat();
  const queryClient = useQueryClient();
  const branding = useBranding();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const image = branding.data?.loginImage ?? null;

  const save = async (next: string | null) => {
    setBusy(true);
    try {
      await api.settings.setLoginImage(next);
      await queryClient.invalidateQueries({ queryKey: qk.branding });
      toast.success(t("settings.loginImageSaved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      // Large enough for a full-height panel, small enough for the API (re-encoded to WebP).
      let data = await imageFileToDataUrl(file, 1600, 0.8);
      if (data.length > 550_000) data = await imageFileToDataUrl(file, 1200, 0.7);
      await save(data);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <Panel title={t("settings.loginImage")} subtitle={t("settings.loginImageSub")}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="relative aspect-[3/4] w-40 shrink-0 overflow-hidden rounded-xl border bg-muted">
          {image ? (
            <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
          ) : (
            <StoreIllustration className="absolute inset-0 size-full" />
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-card/60">
              <Loader2 className="size-6 animate-spin" />
            </div>
          )}
        </div>
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">{t("settings.loginImageHelp")}</p>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" disabled={busy} onClick={() => fileRef.current?.click()}>
              <ImagePlus /> {t("settings.loginImageChoose")}
            </Button>
            {image && (
              <Button variant="outline" disabled={busy} onClick={() => void save(null)}>
                <RotateCcw /> {t("settings.loginImageReset")}
              </Button>
            )}
          </div>
        </div>
      </div>
    </Panel>
  );
}
