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

  const inspections = await prisma.inspectionLog.findMany({
    where: { extinguisherSerial: serial },
    orderBy: { inspectedAt: "desc" },
  });

  return NextResponse.json({ items: inspections });
}

export async function POST(request: Request, context: { params: Promise<{ serial: string }> }) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { serial } = await context.params;

  const extinguisher = await prisma.extinguisher.findUnique({
    where: { serialNumber: serial },
  });

  if (!extinguisher) {
    return NextResponse.json({ message: "Extinguisher not found" }, { status: 404 });
  }

  const body = await request.json();
  const inspectedAt = parseDate(body.inspectedAt) ?? new Date();

  const inspection = await prisma.inspectionLog.create({
    data: {
      extinguisherSerial: serial,
      inspectedByUserId: session.user.id,
      inspectedByName: session.user.name ?? "Technician",
      status: body.status ?? extinguisher.status,
      result: body.result ?? extinguisher.inspectionResult,
      remarks: body.remarks ?? null,
      photoUrl: body.photoUrl ?? null,
      gpsLatitude: typeof body.gpsLatitude === "number" ? body.gpsLatitude : extinguisher.gpsLatitude,
      gpsLongitude: typeof body.gpsLongitude === "number" ? body.gpsLongitude : extinguisher.gpsLongitude,
      inspectedAt,
    },
  });

  const update = await prisma.extinguisher.update({
    where: { serialNumber: serial },
    data: {
      status: inspection.status,
      inspectionResult: inspection.result,
      lastInspectionDate: inspectedAt,
      nextInspectionDueDate: parseDate(body.nextInspectionDueDate) ?? extinguisher.nextInspectionDueDate,
      refillDueDate: parseDate(body.refillDueDate) ?? extinguisher.refillDueDate,
      remarks: inspection.remarks,
      scannedByUserId: session.user.id,
      scanDateTime: inspectedAt,
      gpsLatitude: typeof body.gpsLatitude === "number" ? body.gpsLatitude : extinguisher.gpsLatitude,
      gpsLongitude: typeof body.gpsLongitude === "number" ? body.gpsLongitude : extinguisher.gpsLongitude,
    },
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
        take: 5,
      },
    },
  });

  await syncExtinguisherToSheets(update, inspection);

  return NextResponse.json({ item: inspection, extinguisher: update });
}
