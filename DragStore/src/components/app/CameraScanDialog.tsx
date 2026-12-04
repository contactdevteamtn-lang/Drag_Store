import { Camera } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useFormat } from "@/hooks/useFormat";
import { emitScan } from "@/lib/scan-bus";
import { CameraScanner } from "./CameraScanner";

/** Webcam / phone / tablet camera scan: publishes the first decoded code on the scan bus. */
export function CameraScanDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useFormat();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Camera className="size-5 text-primary" /> {t("pos.camera")}
          </DialogTitle>
          <DialogDescription>EAN-13 · EAN-8 · UPC · Code 128 · Code 39 · QR</DialogDescription>
        </DialogHeader>
        {open && (
          <CameraScanner
            onCode={(code) => {
              onOpenChange(false);
              emitScan(code, "camera");
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
