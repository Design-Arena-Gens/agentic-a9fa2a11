"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type ReactNode } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useSession, signOut } from "next-auth/react";
import { enqueueOffline, useOfflineQueue, type OfflineInspectionPayload } from "@/hooks/useOfflineQueue";
import { format } from "date-fns";

const Scanner = dynamic(() => import("@yudiel/react-qr-scanner").then((mod) => mod.Scanner), {
  ssr: false,
});

const technicianSchema = z.object({
  serialNumber: z.string().min(3),
  qrCodeId: z.string().optional(),
  type: z.string().default("ABC"),
  capacity: z.string().default("6kg"),
  manufacturingYear: z.string().optional(),
  expiryYear: z.string().optional(),
  customerName: z.string().min(1),
  siteName: z.string().min(1),
  buildingName: z.string().optional(),
  floor: z.string().optional(),
  locationDescription: z.string().optional(),
  status: z.string().min(1),
  inspectionResult: z.string().min(1),
  remarks: z.string().optional(),
  nextInspectionDueDate: z.string().optional(),
  refillDueDate: z.string().optional(),
});

type TechnicianForm = z.infer<typeof technicianSchema>;

function parseQrPayload(raw: string) {
  try {
    const parsed = JSON.parse(raw);
    return {
      serialNumber: parsed.serialNumber ?? parsed.serial ?? "",
      qrCodeId: parsed.qrCodeId ?? parsed.code ?? "",
      type: parsed.type ?? "",
      capacity: parsed.capacity ?? "",
      manufacturingYear: parsed.manufacturingYear?.toString() ?? parsed.mfgYear?.toString() ?? "",
      expiryYear: parsed.expiryYear?.toString() ?? "",
    };
  } catch {
    const parts = raw.split(/[,|;]/).map((p) => p.trim());
    const [serialNumber, type, capacity, year] = parts;
    return {
      serialNumber: serialNumber ?? "",
      qrCodeId: raw,
      type: type ?? "",
      capacity: capacity ?? "",
      manufacturingYear: year ?? "",
      expiryYear: "",
    };
  }
}

async function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function TechnicianPage() {
  const { data: session } = useSession();
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [gps, setGps] = useState<{ latitude: number | null; longitude: number | null }>({
    latitude: null,
    longitude: null,
  });
  const [message, setMessage] = useState<string | null>(null);
  const [currentStatusColor, setCurrentStatusColor] = useState("bg-emerald-500/20 text-emerald-400");
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
    watch,
  } = useForm<TechnicianForm>({
    resolver: zodResolver(technicianSchema) as Resolver<TechnicianForm>,
    defaultValues: {
      type: "ABC",
      capacity: "6kg",
      status: "OK",
      inspectionResult: "PASS",
    },
  });

  const status = watch("status");

  useEffect(() => {
    let color = "bg-emerald-500/20 text-emerald-400";
    if (status === "NEEDS_REFILL") color = "bg-amber-500/20 text-amber-400";
    if (status === "EXPIRED" || status === "DAMAGED") color = "bg-rose-500/20 text-rose-400";
    setCurrentStatusColor(color);
  }, [status]);

  const fetchExtinguisher = useCallback(async (serial: string) => {
    try {
      const response = await fetch(`/api/extinguishers/${serial}`);
      if (!response.ok) {
        return null;
      }
      const data = await response.json();
      return data.item;
    } catch (error) {
      console.error("Failed to fetch extinguisher", error);
      return null;
    }
  }, []);

  const onScanDetected = useCallback(
    async (raw: string) => {
      if (!raw || raw === scanResult) return;
      const parsed = parseQrPayload(raw);
      if (!parsed.serialNumber) {
        setScanError("QR code missing serial number.");
        return;
      }
      setScanError(null);
      setScanResult(raw);
      const existing = await fetchExtinguisher(parsed.serialNumber);
      const defaults: TechnicianForm = {
        serialNumber: parsed.serialNumber,
        qrCodeId: parsed.qrCodeId ?? existing?.qrCodeId ?? "",
        type: parsed.type || existing?.type || "ABC",
        capacity: parsed.capacity || existing?.capacity || "6kg",
        manufacturingYear:
          parsed.manufacturingYear || existing?.manufacturingYear?.toString() || new Date().getFullYear().toString(),
        expiryYear:
          parsed.expiryYear ||
          existing?.expiryYear?.toString() ||
          (new Date().getFullYear() + 5).toString(),
        customerName: existing?.customerName || "Customer",
        siteName: existing?.siteName || "Site",
        buildingName: existing?.buildingName || "",
        floor: existing?.floor || "",
        locationDescription: existing?.locationDescription || "",
        status: existing?.status || "OK",
        inspectionResult: existing?.inspectionResult || "PASS",
        remarks: existing?.remarks || "",
        nextInspectionDueDate: existing?.nextInspectionDueDate
          ? format(new Date(existing.nextInspectionDueDate), "yyyy-MM-dd")
          : "",
        refillDueDate: existing?.refillDueDate ? format(new Date(existing.refillDueDate), "yyyy-MM-dd") : "",
      };
      reset(defaults);
      setMessage(existing ? "Loaded extinguisher details." : "New extinguisher detected. Fill in missing info.");
    },
    [fetchExtinguisher, reset, scanResult]
  );

  useEffect(() => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          setGps({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          });
        },
        () => setMessage("Unable to access GPS. Location will not be recorded."),
        { enableHighAccuracy: true, timeout: 10000 }
      );
    } else {
      setMessage("GPS not supported on this device.");
    }
  }, []);

  const flushQueue = useCallback(async (items: OfflineInspectionPayload[]) => {
    for (const item of items) {
      await fetch("/api/extinguishers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
    }
    setLastSyncedAt(new Date());
  }, []);

  useOfflineQueue(flushQueue);

  const submitHandler = handleSubmit(async (values) => {
    if (!values.serialNumber) {
      setMessage("Scan a QR code first.");
      return;
    }
    setIsLoading(true);
    setMessage(null);

    const photoPayload = photo;
    if (!photoPayload) {
      setPhoto(null);
    }

    const payload = {
      ...values,
      manufacturingYear: values.manufacturingYear ? Number(values.manufacturingYear) : undefined,
      expiryYear: values.expiryYear ? Number(values.expiryYear) : undefined,
      gpsLatitude: gps.latitude,
      gpsLongitude: gps.longitude,
      inspection: {
        status: values.status,
        result: values.inspectionResult,
        remarks: values.remarks,
        photoUrl: photoPayload,
      },
      photoUrl: photoPayload,
    };

    const execute = async () => {
      const response = await fetch("/api/extinguishers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error("Failed to save inspection");
      }
      const data = await response.json();
      setMessage("Inspection saved successfully.");
      setLastSyncedAt(new Date());
      return data;
    };

    try {
      if (!navigator.onLine) {
        await enqueueOffline(payload);
        setMessage("No internet connection. Data stored and will sync automatically.");
      } else {
        await execute();
      }
    } catch (error) {
      console.error(error);
      await enqueueOffline(payload);
      setMessage("Network issue. Stored offline and will sync when back online.");
    } finally {
      setIsLoading(false);
      setPhoto(null);
    }
  });

  const statusBadge = useMemo(
    () => (
      <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${currentStatusColor}`}>
        {status}
      </span>
    ),
    [currentStatusColor, status]
  );

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const base64 = await fileToBase64(file);
      setPhoto(base64);
    }
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 p-4 pb-24 sm:p-8">
      <header className="flex items-center justify-between rounded-3xl border border-slate-800 bg-slate-900/70 px-6 py-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Technician Console</h1>
          <p className="text-xs text-slate-400">
            {session?.user?.name ? `Signed in as ${session.user.name}` : "Signed in"}
          </p>
        </div>
        <div className="flex items-center gap-4 text-right text-xs text-slate-500">
          {gps.latitude && gps.longitude ? (
            <span>
              GPS: {gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)}
            </span>
          ) : (
            <span>GPS pending…</span>
          )}
          {lastSyncedAt && (
            <p className="text-emerald-400">
              Synced {format(lastSyncedAt, "MMM d, HH:mm:ss")}
            </p>
          )}
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="rounded-full border border-slate-600 px-3 py-1 text-xs font-semibold text-slate-200 transition hover:border-emerald-500 hover:text-emerald-300"
          >
            Sign Out
          </button>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">1. Scan QR Code</h2>
            <div className="mt-4 overflow-hidden rounded-2xl border border-slate-800 bg-black/40">
              <Scanner
                onScan={(result) => {
                  const [content] = result;
                  if (content?.rawValue) onScanDetected(content.rawValue);
                }}
                onError={(error) =>
                  setScanError(error instanceof Error ? error.message : "Unknown camera error")
                }
                constraints={{
                  facingMode: "environment",
                }}
                styles={{
                  container: {
                    border: "none",
                    backgroundColor: "transparent",
                  },
                  video: {
                    width: "100%",
                    height: "100%",
                  },
                }}
              />
            </div>
            {scanError && <p className="mt-2 text-sm text-rose-400">{scanError}</p>}
            {message && <p className="mt-2 text-sm text-emerald-400">{message}</p>}
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">2. Inspection Details</h2>
              {statusBadge}
            </div>
            <form className="mt-4 grid gap-4" onSubmit={submitHandler}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Serial Number" error={errors.serialNumber?.message}>
                  <input
                    {...register("serialNumber")}
                    className="field-input"
                    placeholder="FX-1234"
                  />
                </Field>
                <Field label="QR Code ID" error={errors.qrCodeId?.message}>
                  <input {...register("qrCodeId")} className="field-input" placeholder="QR-001" />
                </Field>
                <Field label="Type" error={errors.type?.message}>
                  <select {...register("type")} className="field-input">
                    <option value="ABC">ABC</option>
                    <option value="CO2">CO2</option>
                    <option value="WATER">Water</option>
                    <option value="FOAM">Foam</option>
                    <option value="DCP">DCP</option>
                  </select>
                </Field>
                <Field label="Capacity" error={errors.capacity?.message}>
                  <input {...register("capacity")} className="field-input" placeholder="6kg" />
                </Field>
                <Field label="Manufacturing Year">
                  <input {...register("manufacturingYear")} className="field-input" placeholder="2023" />
                </Field>
                <Field label="Expiry Year">
                  <input {...register("expiryYear")} className="field-input" placeholder="2028" />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Customer Name" error={errors.customerName?.message}>
                  <input {...register("customerName")} className="field-input" placeholder="Acme Mall" />
                </Field>
                <Field label="Site Name" error={errors.siteName?.message}>
                  <input {...register("siteName")} className="field-input" placeholder="Main Facility" />
                </Field>
                <Field label="Building">
                  <input {...register("buildingName")} className="field-input" placeholder="Tower A" />
                </Field>
                <Field label="Floor">
                  <input {...register("floor")} className="field-input" placeholder="Basement" />
                </Field>
              </div>
              <Field label="Exact Location">
                <textarea
                  {...register("locationDescription")}
                  className="field-input h-24 resize-none"
                  placeholder="Loading bay near exit doors"
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Current Status">
                  <select {...register("status")} className="field-input">
                    <option value="OK">OK</option>
                    <option value="NEEDS_REFILL">Needs Refill</option>
                    <option value="EXPIRED">Expired</option>
                    <option value="DAMAGED">Damaged</option>
                  </select>
                </Field>
                <Field label="Inspection Result">
                  <select {...register("inspectionResult")} className="field-input">
                    <option value="PASS">Pass</option>
                    <option value="FAIL">Fail</option>
                  </select>
                </Field>
                <Field label="Next Inspection Due">
                  <input {...register("nextInspectionDueDate")} type="date" className="field-input" />
                </Field>
                <Field label="Refill Due">
                  <input {...register("refillDueDate")} type="date" className="field-input" />
                </Field>
              </div>
              <Field label="Remarks">
                <textarea
                  {...register("remarks")}
                  className="field-input h-24 resize-none"
                  placeholder="Any observations, damages or instructions"
                />
              </Field>
              <Field label="Photo Evidence (optional)">
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoChange}
                  className="w-full text-sm text-slate-300 file:mr-4 file:rounded-full file:border-0 file:bg-emerald-500 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-emerald-400"
                />
              </Field>
              <button
                type="submit"
                className="mt-2 flex h-14 items-center justify-center rounded-2xl bg-emerald-500 text-base font-semibold uppercase tracking-wide text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800"
                disabled={isLoading}
              >
                {isLoading ? "Saving..." : "Save Inspection"}
              </button>
            </form>
          </div>
        </div>

        <aside className="flex flex-col gap-6">
          <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Quick Tips</h2>
            <ul className="mt-4 space-y-3 text-sm text-slate-300">
              <li>• Ensure the QR code is clean before scanning.</li>
              <li>• If offline, scans are cached and sync automatically.</li>
              <li>• Photos help admins verify inspection quality.</li>
              <li>• Highlight issues with clear remarks.</li>
            </ul>
          </div>
          <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-300">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">Workflow</h2>
            <ol className="mt-3 space-y-2">
              <li>1. Login and scan extinguisher QR code.</li>
              <li>2. Review existing details and update status.</li>
              <li>3. Capture GPS and photo if required.</li>
              <li>4. Save to sync with dashboard & Google Sheets.</li>
            </ol>
          </div>
        </aside>
      </section>
    </div>
  );
}

function Field({ label, children, error }: { label: string; children: ReactNode; error?: string }) {
  return (
    <label className="flex flex-col text-sm text-slate-200">
      <span className="mb-2 font-medium text-slate-300">{label}</span>
      {children}
      {error && <span className="mt-1 text-xs text-rose-400">{error}</span>}
    </label>
  );
}
