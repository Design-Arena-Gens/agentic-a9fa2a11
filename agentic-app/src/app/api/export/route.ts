import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import Papa from "papaparse";
import * as XLSX from "xlsx";

export async function GET(request: Request) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "csv";

  const extinguishers = await prisma.extinguisher.findMany({
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
        take: 1,
      },
    },
  });

  const rows = extinguishers.map((ext) => ({
    serialNumber: ext.serialNumber,
    qrCodeId: ext.qrCodeId,
    type: ext.type,
    capacity: ext.capacity,
    manufacturingYear: ext.manufacturingYear,
    expiryYear: ext.expiryYear,
    customerName: ext.customerName,
    siteName: ext.siteName,
    buildingName: ext.buildingName,
    floor: ext.floor,
    locationDescription: ext.locationDescription,
    gpsLatitude: ext.gpsLatitude,
    gpsLongitude: ext.gpsLongitude,
    installationDate: ext.installationDate?.toISOString() ?? "",
    lastInspectionDate: ext.lastInspectionDate?.toISOString() ?? "",
    nextInspectionDueDate: ext.nextInspectionDueDate?.toISOString() ?? "",
    refillDueDate: ext.refillDueDate?.toISOString() ?? "",
    status: ext.status,
    inspectionResult: ext.inspectionResult,
    remarks: ext.remarks,
    scannedBy: ext.scannedBy?.name ?? "",
    scanDateTime: ext.scanDateTime?.toISOString() ?? "",
    latestInspectionRemarks: ext.inspectionLogs[0]?.remarks ?? "",
  }));

  if (format === "xlsx") {
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Extinguishers");
    const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "buffer" });

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="extinguishers.xlsx"`,
      },
    });
  }

  const csv = Papa.unparse(rows, { header: true });
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="extinguishers.csv"`,
    },
  });
}
