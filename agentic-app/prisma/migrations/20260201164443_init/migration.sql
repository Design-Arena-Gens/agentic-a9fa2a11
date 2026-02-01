-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'TECHNICIAN',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Extinguisher" (
    "serialNumber" TEXT NOT NULL PRIMARY KEY,
    "qrCodeId" TEXT,
    "type" TEXT NOT NULL,
    "capacity" TEXT NOT NULL,
    "manufacturingYear" INTEGER NOT NULL,
    "expiryYear" INTEGER NOT NULL,
    "customerName" TEXT NOT NULL,
    "siteName" TEXT NOT NULL,
    "buildingName" TEXT NOT NULL,
    "floor" TEXT NOT NULL,
    "locationDescription" TEXT NOT NULL,
    "gpsLatitude" REAL,
    "gpsLongitude" REAL,
    "installationDate" DATETIME,
    "lastInspectionDate" DATETIME,
    "nextInspectionDueDate" DATETIME,
    "refillDueDate" DATETIME,
    "status" TEXT NOT NULL DEFAULT 'OK',
    "inspectionResult" TEXT NOT NULL DEFAULT 'PASS',
    "scannedByUserId" TEXT,
    "scanDateTime" DATETIME,
    "remarks" TEXT,
    "photoUrl" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Extinguisher_scannedByUserId_fkey" FOREIGN KEY ("scannedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "InspectionLog" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "extinguisherSerial" TEXT NOT NULL,
    "inspectedByUserId" TEXT,
    "inspectedByName" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "remarks" TEXT,
    "photoUrl" TEXT,
    "gpsLatitude" REAL,
    "gpsLongitude" REAL,
    "inspectedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "InspectionLog_extinguisherSerial_fkey" FOREIGN KEY ("extinguisherSerial") REFERENCES "Extinguisher" ("serialNumber") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "InspectionLog_inspectedByUserId_fkey" FOREIGN KEY ("inspectedByUserId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" DATETIME NOT NULL,
    CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_token_key" ON "VerificationToken"("token");

-- CreateIndex
CREATE UNIQUE INDEX "VerificationToken_identifier_token_key" ON "VerificationToken"("identifier", "token");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "Account_provider_providerAccountId_key" ON "Account"("provider", "providerAccountId");
