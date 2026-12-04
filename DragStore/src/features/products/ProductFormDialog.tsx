import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CheckCircle2, ImagePlus, Loader2, ScanBarcode, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductVisual } from "@/components/app/ProductVisual";
import { ScanToolbar } from "@/components/app/ScanSources";
import { useScanInput } from "@/hooks/useBarcodeScanner";
import { beep } from "@/lib/scan-bus";
import { VAT_RATES, type Product, type VatRate } from "@/lib/types";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, api } from "@/lib/api";
import { imageFileToDataUrl } from "@/lib/image";
import { qk } from "@/hooks/useStoreData";
import { useFormat } from "@/hooks/useFormat";
import { useCategories } from "@/hooks/useStoreData";
import { isValidEan13 } from "@/utils/ean13";
import { parseTND, toInputTND } from "@/utils/currency";
import { marginPct } from "@/utils/invoice";
import { cn } from "@/lib/utils";

const money = z
  .string()
  .trim()
  .min(1, "required")
  .refine((v) => /^\d+([.,]\d{0,3})?$/.test(v), "Format : 1,250");

const schema = z.object({
  name: z.string().trim().min(2, "required"),
  nameAr: z.string().trim(),
  // Filled only by a scan (scanner, phone or camera): never generated nor typed by hand.
  barcode: z
    .string()
    .trim()
    .min(1, "scanRequired")
    .regex(/^[0-9A-Za-z]{4,32}$/, "barcodeFormat")
    .refine((v) => !/^\d{13}$/.test(v) || isValidEan13(v), "invalidEan"),
  brand: z.string().trim(),
  format: z.string().trim().min(1, "required"),
  categoryId: z.string().min(1, "required"),
  purchasePrice: money,
  salePrice: money,
  vatRate: z.enum(["0", "7", "13", "19"]),
  stock: z.coerce.number().int().min(0),
  minStock: z.coerce.number().int().min(0),
  image: z.string(),
});

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

const ERROR_KEYS: Record<string, string> = {
  required: "common.required",
  invalidEan: "products.invalidEan",
  barcodeFormat: "products.barcodeFormat",
  duplicate: "products.duplicate",
  scanRequired: "products.scanRequired",
};

export function ProductFormDialog({
  open,
  onOpenChange,
  product,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  product: Product | null;
}) {
  const { t, categoryName, money: fmt } = useFormat();
  const { list: categories, byId } = useCategories();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);

  const form = useForm<FormInput, unknown, FormOutput>({ resolver: zodResolver(schema) });
  const { register, handleSubmit, reset, setValue, watch, setError, formState } = form;
  const { errors, isSubmitting } = formState;
  const firstCategory = categories[0]?.id ?? "";

  useEffect(() => {
    if (!open) return;
    reset(
      product
        ? {
            name: product.name,
            nameAr: product.nameAr,
            barcode: product.barcode,
            brand: product.brand,
            format: product.format,
            categoryId: product.categoryId,
            purchasePrice: toInputTND(product.purchasePrice),
            salePrice: toInputTND(product.salePrice),
            vatRate: String(product.vatRate) as FormInput["vatRate"],
            stock: product.stock,
            minStock: product.minStock,
            image: product.image ?? "",
          }
        : {
            name: "",
            nameAr: "",
            barcode: "",
            brand: "",
            format: "",
            categoryId: firstCategory,
            purchasePrice: "",
            salePrice: "",
            vatRate: "19",
            stock: 0,
            minStock: 5,
            image: "",
          },
    );
  }, [open, product, reset, firstCategory]);

  const values = watch();

  // While the form is open, every scan fills the barcode field.
  useScanInput(
    (code) => {
      setValue("barcode", code, { shouldValidate: true, shouldDirty: true });
      beep(true);
    },
    { enabled: open },
  );
  const pp = parseTND(values.purchasePrice ?? "");
  const sp = parseTND(values.salePrice ?? "");
  const vat = Number(values.vatRate ?? 19) as VatRate;
  const margin = pp > 0 && sp > 0 ? marginPct(pp, sp, vat) : null;

  const onSubmit = handleSubmit(async (v) => {
    try {
      const data = {
        name: v.name,
        nameAr: v.nameAr,
        barcode: v.barcode,
        brand: v.brand,
        format: v.format,
        categoryId: v.categoryId,
        purchasePrice: parseTND(v.purchasePrice),
        salePrice: parseTND(v.salePrice),
        vatRate: Number(v.vatRate) as VatRate,
        stock: v.stock,
        minStock: v.minStock,
        image: v.image || undefined,
        active: product?.active ?? true,
      };
      if (product) await api.products.update(product.id, data);
      else await api.products.create(data);
      void queryClient.invalidateQueries({ queryKey: qk.products });
      toast.success(t("products.saved"));
      onOpenChange(false);
    } catch (e) {
      if (e instanceof ApiError && e.code === "DUPLICATE_BARCODE")
        setError("barcode", { message: "duplicate" });
      else toast.error(e instanceof Error ? e.message : String(e));
    }
  });

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setValue("image", await imageFileToDataUrl(file), { shouldDirty: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  const err = (name: keyof FormInput) => {
    const m = errors[name]?.message;
    if (!m) return null;
    const key = ERROR_KEYS[m];
    return <p className="mt-1 text-xs text-destructive">{key ? t(key) : m}</p>;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{product ? t("products.edit") : t("products.new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-6 md:grid-cols-[180px_1fr]">
          <div className="mx-auto w-40 space-y-3 md:mx-0 md:w-auto">
            <div className="relative">
              <ProductVisual
                name={values.name || "?"}
                format={values.format || "—"}
                image={values.image || undefined}
                category={byId.get(values.categoryId ?? "")}
              />
              {values.image && (
                <button
                  type="button"
                  onClick={() => setValue("image", "")}
                  className="absolute end-2 top-2 rounded-full bg-card p-1 shadow-card"
                  aria-label={t("products.removeImage")}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => fileRef.current?.click()}
            >
              <ImagePlus /> {t("products.uploadImage")}
            </Button>
            {margin != null && (
              <div className="rounded-xl bg-muted p-3 text-center">
                <div className="text-xs text-muted-foreground">{t("products.margin")}</div>
                <div
                  className={`font-mono text-xl font-bold ${margin < 0 ? "text-destructive" : "text-success"}`}
                >
                  {margin.toFixed(1)}%
                </div>
                <div className="text-xs text-muted-foreground">
                  {t("products.priceHT", { value: fmt(Math.round(sp / (1 + vat / 100))) })}
                </div>
              </div>
            )}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t("products.name")} className="sm:col-span-2">
              <Input {...register("name")} />
              {err("name")}
            </Field>
            <Field label={t("products.nameAr")} className="sm:col-span-2">
              <Input dir="rtl" {...register("nameAr")} />
            </Field>
            <Field label={t("products.barcode")} className="sm:col-span-2">
              <div className="flex gap-2">
                <div
                  className={cn(
                    "flex h-11 flex-1 items-center gap-2 rounded-md border-2 border-dashed px-3",
                    values.barcode
                      ? "border-success/50 bg-success-soft/40"
                      : "border-primary/40 bg-primary-soft/40",
                  )}
                  aria-live="polite"
                >
                  {values.barcode ? (
                    <CheckCircle2 className="size-4 shrink-0 text-success" />
                  ) : (
                    <ScanBarcode className="size-4 shrink-0 animate-pulse text-primary" />
                  )}
                  <input
                    readOnly
                    tabIndex={-1}
                    {...register("barcode")}
                    placeholder={t("products.scanPrompt")}
                    className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none placeholder:font-sans placeholder:text-muted-foreground"
                  />
                </div>
                <ScanToolbar allowManual={false} compact />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{t("products.scanOnly")}</p>
              {err("barcode")}
            </Field>
            <Field label={t("products.brand")}>
              <Input {...register("brand")} />
            </Field>
            <Field label={t("products.format")}>
              <Input placeholder="500 g, 1 L…" {...register("format")} />
              {err("format")}
            </Field>
            <Field label={t("products.category")}>
              <select
                {...register("categoryId")}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {categoryName(c)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("products.vatRate")}>
              <select
                {...register("vatRate")}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {VAT_RATES.map((r) => (
                  <option key={r} value={String(r)}>
                    {r} %
                  </option>
                ))}
              </select>
            </Field>
            <Field label={`${t("products.purchasePrice")} (DT)`}>
              <Input
                className="font-mono"
                inputMode="decimal"
                placeholder="0,000"
                {...register("purchasePrice")}
              />
              {err("purchasePrice")}
            </Field>
            <Field label={`${t("products.salePrice")} (DT)`}>
              <Input
                className="font-mono"
                inputMode="decimal"
                placeholder="0,000"
                {...register("salePrice")}
              />
              {err("salePrice")}
            </Field>
            <Field label={t("products.stock")}>
              <Input type="number" min={0} className="font-mono" {...register("stock")} />
            </Field>
            <Field label={t("products.minStock")}>
              <Input type="number" min={0} className="font-mono" {...register("minStock")} />
            </Field>
          </div>
          <DialogFooter className="md:col-span-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="brand" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />} {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Field({
  label,
  children,
  className = "",
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  );
}
