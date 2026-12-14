-- CreateEnum
CREATE TYPE "BordereauStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'NEEDS_REVIEW', 'VALIDATED', 'FAILED');

-- AlterTable
ALTER TABLE "Parcel" ADD COLUMN     "bordereauId" TEXT;

-- CreateTable
CREATE TABLE "Bordereau" (
    "id" TEXT NOT NULL,
    "reference" TEXT,
    "originalImagePath" TEXT NOT NULL,
    "status" "BordereauStatus" NOT NULL DEFAULT 'RECEIVED',
    "extractedData" JSONB,
    "confidenceScore" DOUBLE PRECISION,
    "processingError" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "agencyId" TEXT,

    CONSTRAINT "Bordereau_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Bordereau_status_receivedAt_idx" ON "Bordereau"("status", "receivedAt");

-- CreateIndex
CREATE INDEX "Bordereau_agencyId_idx" ON "Bordereau"("agencyId");

-- AddForeignKey
ALTER TABLE "Parcel" ADD CONSTRAINT "Parcel_bordereauId_fkey" FOREIGN KEY ("bordereauId") REFERENCES "Bordereau"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bordereau" ADD CONSTRAINT "Bordereau_agencyId_fkey" FOREIGN KEY ("agencyId") REFERENCES "Agency"("id") ON DELETE SET NULL ON UPDATE CASCADE;
