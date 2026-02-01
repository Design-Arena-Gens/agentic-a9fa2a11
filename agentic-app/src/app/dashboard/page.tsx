"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO, differenceInDays } from "date-fns";
import { useSession, signOut } from "next-auth/react";

type Extinguisher = {
  serialNumber: string;
  qrCodeId: string | null;
  type: string;
  capacity: string;
  manufacturingYear: number;
  expiryYear: number;
  customerName: string;
  siteName: string;
  buildingName: string;
  floor: string;
  locationDescription: string;
  gpsLatitude: number | null;
  gpsLongitude: number | null;
  installationDate: string | null;
  lastInspectionDate: string | null;
  nextInspectionDueDate: string | null;
  refillDueDate: string | null;
  status: string;
  inspectionResult: string;
  remarks: string | null;
  scanDateTime: string | null;
  photoUrl: string | null;
  scannedBy?: {
    name: string | null;
  } | null;
  inspectionLogs: {
    id: string;
    inspectedAt: string;
    inspectedByName: string;
    status: string;
    result: string;
    remarks: string | null;
  }[];
};

type Summary = {
  total: number;
  dueInspection: number;
  dueRefill: number;
  expired: number;
};

type Filters = {
  customer: string;
  site: string;
  status: string;
  search: string;
};

async function fetchExtinguishers(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.customer) params.set("customer", filters.customer);
  if (filters.site) params.set("site", filters.site);
  if (filters.status) params.set("status", filters.status);
  if (filters.search) params.set("search", filters.search);

  const response = await fetch(`/api/extinguishers?${params.toString()}`);
  if (!response.ok) {
    throw new Error("Failed to load extinguishers");
  }
  return (await response.json()) as { items: Extinguisher[]; summary: Summary };
}

export default function DashboardPage() {
  const { data: session } = useSession();
  const [filters, setFilters] = useState<Filters>({ customer: "", site: "", status: "", search: "" });
  const [selected, setSelected] = useState<Extinguisher | null>(null);
  const [isUpdating, setIsUpdating] = useState(false);
  const { data, refetch, isLoading, isFetching } = useQuery({
    queryKey: ["extinguishers", filters],
    queryFn: () => fetchExtinguishers(filters),
  });

  const customers = useMemo(() => {
    if (!data?.items) return [];
    return Array.from(new Set(data.items.map((item) => item.customerName))).sort();
  }, [data]);

  const sites = useMemo(() => {
    if (!data?.items) return [];
    return Array.from(new Set(data.items.map((item) => item.siteName))).sort();
  }, [data]);

  const statuses = ["", "OK", "NEEDS_REFILL", "EXPIRED", "DAMAGED"];

  const handleUpdate = async () => {
    if (!selected) return;
    setIsUpdating(true);
    try {
      const response = await fetch(`/api/extinguishers/${selected.serialNumber}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selected),
      });
      if (!response.ok) {
        throw new Error("Failed to update extinguisher");
      }
      await refetch();
      setSelected(null);
    } catch (error) {
      console.error(error);
    } finally {
      setIsUpdating(false);
    }
  };

  const formatDate = (value: string | null) => {
    if (!value) return "—";
    try {
      const parsed = typeof value === "string" ? parseISO(value) : new Date(value);
      return format(parsed, "MMM d, yyyy");
    } catch {
      return "—";
    }
  };

  const getRowAccent = (item: Extinguisher) => {
    const now = new Date();
    const due = item.nextInspectionDueDate ? parseISO(item.nextInspectionDueDate) : null;
    const refill = item.refillDueDate ? parseISO(item.refillDueDate) : null;
    const daysToInspection = due ? differenceInDays(due, now) : null;
    const daysToRefill = refill ? differenceInDays(refill, now) : null;

    if (item.status === "EXPIRED" || item.status === "DAMAGED") {
      return "border border-rose-500/40 bg-rose-500/5";
    }
    if ((daysToInspection !== null && daysToInspection <= 30) || (daysToRefill !== null && daysToRefill <= 30)) {
      return "border border-amber-500/30 bg-amber-500/5";
    }
    return "border border-slate-800/80 bg-slate-900/50";
  };

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-6 p-4 pb-24 sm:p-8">
      <header className="rounded-3xl border border-slate-800 bg-slate-900/70 px-6 py-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-white">Admin Dashboard</h1>
            <p className="text-sm text-slate-400">
              Monitor extinguisher health across all customer sites in real-time.
            </p>
            {session?.user?.name && (
              <p className="mt-1 text-xs text-slate-500">Signed in as {session.user.name}</p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href="/api/export?format=csv"
              className="rounded-full bg-emerald-500 px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-400"
            >
              Export CSV
            </a>
            <a
              href="/api/export?format=xlsx"
              className="rounded-full border border-emerald-500 px-4 py-2 text-sm font-semibold text-emerald-300 transition hover:bg-emerald-500/10"
            >
              Export Excel
            </a>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="rounded-full border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-emerald-500 hover:text-emerald-300"
            >
              Sign Out
            </button>
          </div>
        </div>
        {data?.summary && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <SummaryCard title="Total Extinguishers" value={data.summary.total} accent="bg-slate-800 text-white" />
            <SummaryCard title="Due for Inspection" value={data.summary.dueInspection} accent="bg-amber-500 text-black" />
            <SummaryCard title="Due for Refill" value={data.summary.dueRefill} accent="bg-blue-500 text-white" />
            <SummaryCard title="Expired Units" value={data.summary.expired} accent="bg-rose-500 text-white" />
          </div>
        )}
      </header>

      <section className="rounded-3xl border border-slate-800 bg-slate-900/70 px-6 py-6">
        <div className="grid gap-4 md:grid-cols-4">
          <input
            className="field-input"
            placeholder="Search serial, location or customer"
            value={filters.search}
            onChange={(event) => setFilters((prev) => ({ ...prev, search: event.target.value }))}
          />
          <select
            className="field-input"
            value={filters.customer}
            onChange={(event) => setFilters((prev) => ({ ...prev, customer: event.target.value }))}
          >
            <option value="">All Customers</option>
            {customers.map((customer) => (
              <option key={customer} value={customer}>
                {customer}
              </option>
            ))}
          </select>
          <select
            className="field-input"
            value={filters.site}
            onChange={(event) => setFilters((prev) => ({ ...prev, site: event.target.value }))}
          >
            <option value="">All Sites</option>
            {sites.map((site) => (
              <option key={site} value={site}>
                {site}
              </option>
            ))}
          </select>
          <select
            className="field-input"
            value={filters.status}
            onChange={(event) => setFilters((prev) => ({ ...prev, status: event.target.value }))}
          >
            {statuses.map((status) => (
              <option key={status || "all"} value={status}>
                {status ? status.replace("_", " ") : "All Statuses"}
              </option>
            ))}
          </select>
        </div>

        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-800">
          <table className="min-w-full table-auto divide-y divide-slate-800">
            <thead className="bg-slate-900/90 text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th className="px-4 py-3 text-left">Serial</th>
                <th className="px-4 py-3 text-left">Customer / Site</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Location</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-left">Next Inspection</th>
                <th className="px-4 py-3 text-left">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 text-sm text-slate-200">
              {isLoading || isFetching ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    Loading records...
                  </td>
                </tr>
              ) : data?.items?.length ? (
                data.items.map((item) => (
                  <tr key={item.serialNumber} className={`${getRowAccent(item)} transition`}>
                    <td className="px-4 py-4 font-semibold text-white">{item.serialNumber}</td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-100">{item.customerName}</p>
                      <p className="text-xs text-slate-400">{item.siteName}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p>{item.type}</p>
                      <p className="text-xs text-slate-400">{item.capacity}</p>
                    </td>
                    <td className="px-4 py-4">
                      <p>{item.locationDescription}</p>
                      <p className="text-xs text-slate-500">
                        {item.buildingName} • {item.floor}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-4 py-4">
                      <p>{formatDate(item.nextInspectionDueDate)}</p>
                      <p className="text-xs text-slate-400">
                        Last: {formatDate(item.lastInspectionDate)}
                      </p>
                    </td>
                    <td className="px-4 py-4">
                      <button
                        onClick={() => setSelected(JSON.parse(JSON.stringify(item)))}
                        className="rounded-full border border-emerald-500/80 px-3 py-1 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/10"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                    No extinguishers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-sm">
          <div className="h-full w-full max-w-xl overflow-y-auto border-l border-slate-800 bg-slate-900/95 p-6">
            <div className="flex items-start justify-between">
              <h2 className="text-lg font-semibold text-white">Edit Extinguisher</h2>
              <button
                onClick={() => setSelected(null)}
                className="rounded-full border border-slate-700 px-3 py-1 text-xs text-slate-300"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-4 text-sm text-slate-200">
              <Field label="Serial Number">
                <input className="field-input bg-slate-800/60" value={selected.serialNumber} disabled />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Type">
                  <input
                    className="field-input"
                    value={selected.type}
                    onChange={(event) => setSelected((prev) => prev && { ...prev, type: event.target.value })}
                  />
                </Field>
                <Field label="Capacity">
                  <input
                    className="field-input"
                    value={selected.capacity}
                    onChange={(event) => setSelected((prev) => prev && { ...prev, capacity: event.target.value })}
                  />
                </Field>
              </div>
              <Field label="Customer Name">
                <input
                  className="field-input"
                  value={selected.customerName}
                  onChange={(event) => setSelected((prev) => prev && { ...prev, customerName: event.target.value })}
                />
              </Field>
              <Field label="Site Name">
                <input
                  className="field-input"
                  value={selected.siteName}
                  onChange={(event) => setSelected((prev) => prev && { ...prev, siteName: event.target.value })}
                />
              </Field>
              <Field label="Location Description">
                <textarea
                  className="field-input h-24 resize-none"
                  value={selected.locationDescription}
                  onChange={(event) =>
                    setSelected((prev) => prev && { ...prev, locationDescription: event.target.value })
                  }
                />
              </Field>
              <Field label="Status">
                <select
                  className="field-input"
                  value={selected.status}
                  onChange={(event) => setSelected((prev) => prev && { ...prev, status: event.target.value })}
                >
                  <option value="OK">OK</option>
                  <option value="NEEDS_REFILL">Needs Refill</option>
                  <option value="EXPIRED">Expired</option>
                  <option value="DAMAGED">Damaged</option>
                </select>
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Next Inspection Due">
                  <input
                    type="date"
                    className="field-input"
                    value={selected.nextInspectionDueDate?.split("T")[0] ?? ""}
                    onChange={(event) =>
                      setSelected((prev) => prev && { ...prev, nextInspectionDueDate: event.target.value })
                    }
                  />
                </Field>
                <Field label="Refill Due">
                  <input
                    type="date"
                    className="field-input"
                    value={selected.refillDueDate?.split("T")[0] ?? ""}
                    onChange={(event) => setSelected((prev) => prev && { ...prev, refillDueDate: event.target.value })}
                  />
                </Field>
              </div>
              <Field label="Remarks">
                <textarea
                  className="field-input h-24 resize-none"
                  value={selected.remarks ?? ""}
                  onChange={(event) => setSelected((prev) => prev && { ...prev, remarks: event.target.value })}
                />
              </Field>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <h3 className="text-sm font-semibold text-slate-200">Recent Inspections</h3>
                <ul className="mt-3 space-y-3 text-xs text-slate-300">
                  {selected.inspectionLogs.map((log) => (
                    <li key={log.id} className="rounded-xl border border-slate-800/60 bg-slate-950/80 p-3">
                      <p className="font-semibold text-white">
                        {formatDate(log.inspectedAt)} • {log.inspectedByName}
                      </p>
                      <p className="text-xs text-slate-400">
                        Status: {log.status} • Result: {log.result}
                      </p>
                      {log.remarks && <p className="mt-1 text-slate-300">{log.remarks}</p>}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                className="flex w-full items-center justify-center rounded-2xl bg-emerald-500 py-3 text-sm font-semibold uppercase text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800"
                onClick={handleUpdate}
                disabled={isUpdating}
              >
                {isUpdating ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ title, value, accent }: { title: string; value: number; accent: string }) {
  return (
    <div className="rounded-2xl border border-slate-800/80 bg-slate-900/80 p-4">
      <p className="text-xs uppercase tracking-wide text-slate-400">{title}</p>
      <p className={`mt-2 inline-flex rounded-full px-4 py-2 text-base font-semibold ${accent}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const accent =
    status === "OK"
      ? "bg-emerald-500/20 text-emerald-300"
      : status === "NEEDS_REFILL"
        ? "bg-amber-500/20 text-amber-300"
        : "bg-rose-500/20 text-rose-300";
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wide ${accent}`}>
      {status.replace("_", " ")}
    </span>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col text-xs text-slate-200">
      <span className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</span>
      {children}
    </label>
  );
}
