import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import type { Session } from "next-auth";
import { authOptions } from "@/lib/auth";
import { syncExtinguisherToSheets } from "@/lib/googleSheets";
import { addDays } from "date-fns";
import type { Prisma } from "@prisma/client";

function parseDate(value: string | null | undefined) {
  if (!value) return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function buildFilters(searchParams: URLSearchParams) {
  const filters: Prisma.ExtinguisherWhereInput = {};
  const search = searchParams.get("search");
  const status = searchParams.get("status");
  const customer = searchParams.get("customer");
  const site = searchParams.get("site");

  if (search) {
    filters.OR = [
      { serialNumber: { contains: search } },
      { qrCodeId: { contains: search } },
      { customerName: { contains: search } },
      { locationDescription: { contains: search } },
    ];
  }

  if (status) {
    filters.status = status;
  }

  if (customer) {
    filters.customerName = { equals: customer };
  }

  if (site) {
    filters.siteName = { equals: site };
  }

  return filters;
}

export async function GET(request: Request) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const filters = buildFilters(url.searchParams);

  const [extinguishers, total, dueInspection, dueRefill, expired] = await Promise.all([
    prisma.extinguisher.findMany({
      where: filters,
      orderBy: { updatedAt: "desc" },
      include: {
        scannedBy: true,
        inspectionLogs: {
          orderBy: { inspectedAt: "desc" },
          take: 5,
        },
      },
    }),
    prisma.extinguisher.count(),
    prisma.extinguisher.count({
      where: {
        nextInspectionDueDate: {
          lte: addDays(new Date(), 30),
        },
      },
    }),
    prisma.extinguisher.count({
      where: {
        refillDueDate: {
          lte: addDays(new Date(), 30),
        },
      },
    }),
    prisma.extinguisher.count({
      where: {
        expiryYear: {
          lt: new Date().getFullYear(),
        },
      },
    }),
  ]);

  return NextResponse.json({
    items: extinguishers,
    summary: {
      total,
      dueInspection,
      dueRefill,
      expired,
    },
  });
}

export async function POST(request: Request) {
  const session = (await getServerSession(authOptions as any)) as Session | null;
  if (!session) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  const serialNumber = body.serialNumber?.trim();
  if (!serialNumber) {
    return NextResponse.json({ message: "Serial number is required" }, { status: 400 });
  }

  const now = new Date();
  const installationDate = parseDate(body.installationDate);
  const lastInspectionDate = parseDate(body.lastInspectionDate);
  const nextInspectionDueDate = parseDate(body.nextInspectionDueDate);
  const refillDueDate = parseDate(body.refillDueDate);

  const data = {
    serialNumber,
    qrCodeId: body.qrCodeId ?? null,
    type: body.type ?? "ABC",
    capacity: body.capacity ?? "6kg",
    manufacturingYear: Number(body.manufacturingYear) || now.getFullYear(),
    expiryYear: Number(body.expiryYear) || now.getFullYear() + 5,
    customerName: body.customerName ?? "Unknown Customer",
    siteName: body.siteName ?? "Unknown Site",
    buildingName: body.buildingName ?? "Building",
    floor: body.floor ?? "Ground",
    locationDescription: body.locationDescription ?? "Not specified",
    gpsLatitude: body.gpsLatitude ?? null,
    gpsLongitude: body.gpsLongitude ?? null,
    installationDate,
    lastInspectionDate,
    nextInspectionDueDate,
    refillDueDate,
    status: body.status ?? "OK",
    inspectionResult: body.inspectionResult ?? "PASS",
    remarks: body.remarks ?? null,
    photoUrl: body.photoUrl ?? null,
    scannedByUserId: session.user.id,
    scanDateTime: now,
  };

  const extinguisher = await prisma.extinguisher.upsert({
    where: { serialNumber },
    create: data,
    update: {
      ...data,
      createdAt: undefined,
    },
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
        take: 1,
      },
    },
  });

  const inspectionInput = body.inspection as {
    status?: string;
    result?: string;
    remarks?: string;
    photoUrl?: string;
  } | null;

  let inspectionLog = extinguisher.inspectionLogs[0] ?? null;

  if (inspectionInput) {
    inspectionLog = await prisma.inspectionLog.create({
      data: {
        extinguisherSerial: serialNumber,
        inspectedByUserId: session.user.id,
        inspectedByName: session.user.name ?? "Technician",
        status: inspectionInput.status ?? data.status,
        result: inspectionInput.result ?? data.inspectionResult,
        remarks: inspectionInput.remarks ?? data.remarks,
        photoUrl: inspectionInput.photoUrl ?? null,
        gpsLatitude: data.gpsLatitude,
        gpsLongitude: data.gpsLongitude,
      },
    });

    await prisma.extinguisher.update({
      where: { serialNumber },
      data: {
        lastInspectionDate: now,
        inspectionResult: inspectionLog.result,
        status: inspectionLog.status,
        remarks: inspectionLog.remarks,
      },
    });
  }

  const latest = await prisma.extinguisher.findUnique({
    where: { serialNumber },
    include: {
      scannedBy: true,
      inspectionLogs: {
        orderBy: { inspectedAt: "desc" },
        take: 5,
      },
    },
  });

  if (latest) {
    await syncExtinguisherToSheets(latest, inspectionLog ?? undefined);
  }

  return NextResponse.json({ item: latest });
}
