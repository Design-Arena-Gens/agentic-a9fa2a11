import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import { syncExtinguisherToSheets } from "@/lib/googleSheets";

function parseDate(value: string | null | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function GET(_: Request, context: { params: Promise<{ serial: string }> }) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { serial } = await context.params;

  const extinguisher = await prisma.extinguisher.findUnique({
    where: { serialNumber: serial },
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
      },
    },
  });

  if (!extinguisher) {
    return NextResponse.json({ message: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ item: extinguisher });
}

export async function PUT(request: Request, context: { params: Promise<{ serial: string }> }) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session || session.user?.role !== "ADMIN") {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }

  const { serial } = await context.params;
  const body = await request.json();

  const update = {
    qrCodeId: body.qrCodeId ?? undefined,
    type: body.type ?? undefined,
    capacity: body.capacity ?? undefined,
    manufacturingYear: body.manufacturingYear ? Number(body.manufacturingYear) : undefined,
    expiryYear: body.expiryYear ? Number(body.expiryYear) : undefined,
    customerName: body.customerName ?? undefined,
    siteName: body.siteName ?? undefined,
    buildingName: body.buildingName ?? undefined,
    floor: body.floor ?? undefined,
    locationDescription: body.locationDescription ?? undefined,
    gpsLatitude: typeof body.gpsLatitude === "number" ? body.gpsLatitude : undefined,
    gpsLongitude: typeof body.gpsLongitude === "number" ? body.gpsLongitude : undefined,
    installationDate: parseDate(body.installationDate),
    lastInspectionDate: parseDate(body.lastInspectionDate),
    nextInspectionDueDate: parseDate(body.nextInspectionDueDate),
    refillDueDate: parseDate(body.refillDueDate),
    status: body.status ?? undefined,
    inspectionResult: body.inspectionResult ?? undefined,
    remarks: body.remarks ?? undefined,
    photoUrl: body.photoUrl ?? undefined,
  };

  const extinguisher = await prisma.extinguisher.update({
    where: { serialNumber: serial },
    data: update,
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
        take: 5,
      },
    },
  });

  await syncExtinguisherToSheets(extinguisher, extinguisher.inspectionLogs[0]);

  return NextResponse.json({ item: extinguisher });
}
