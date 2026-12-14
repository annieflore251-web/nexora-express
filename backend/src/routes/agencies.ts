
import { Router, type Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { recordAuditLog } from "../lib/audit.js";

const router = Router();

router.use(authenticate);


function handleError(error: unknown, res: Response) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: "Ce code ou cette information unique existe déjà.",
    });
  }

  console.error("Agency API error:", error);

  return res.status(500).json({
    success: false,
    message: "Une erreur inattendue s'est produite.",
  });
}

function getAgencyReportPayload(
  agency: { id: string; name: string; code: string; isActive: boolean; holdingPeriodDays: number | null; commissionRate: number },
  reportDate: Date,
  parcels: {
    id: string;
    trackingNumber: string;
    recipientName: string;
    recipientPhone: string;
    status: string;
    deliveryFee: number | null;
    createdAt: Date;
    deliveredAt: Date | null;
    assignedCourier?: { fullName: string | null } | null;
  }[]
) {
  const totalRevenue = parcels.reduce((sum, parcel) => sum + (parcel.deliveryFee ?? 0), 0);
  const delivered = parcels.filter((parcel) => parcel.status === "DELIVERED").length;
  const inProgress = parcels.filter((parcel) => ["AWAITING_DELIVERY", "OUT_FOR_DELIVERY"].includes(parcel.status)).length;
  const failed = parcels.filter((parcel) => parcel.status === "DELIVERY_FAILED").length;
  const returned = parcels.filter((parcel) => parcel.status === "RETURNED").length;
  const pending = parcels.filter((parcel) => !["DELIVERED", "RETURNED", "DELIVERY_FAILED"].includes(parcel.status)).length;
  const commission = totalRevenue * (agency.commissionRate / 100);

  return {
    success: true,
    date: reportDate.toISOString(),
    agency: {
      id: agency.id,
      name: agency.name,
      code: agency.code,
    },
    summary: {
      totalParcels: parcels.length,
      delivered,
      inProgress,
      failed,
      returned,
      pending,
      totalRevenue,
      commission,
    },
    parcels,
  };
}

// Create an agency
router.post("/", authorize("ADMIN", "COORDINATOR"), async (req: AuthenticatedRequest, res) => {
  try {
    const {
  name,
  code,
  city,
  address,
  phone,
  email,
  holdingPeriodDays,
  commissionRate,
  conventionStartDate,
  conventionEndDate,
  compensationCeiling,
} = req.body;
if (
  holdingPeriodDays !== undefined &&
  holdingPeriodDays !== null &&
  (!Number.isInteger(holdingPeriodDays) || holdingPeriodDays < 1)
) {
  return res.status(400).json({
    success: false,
    message:
      "Le délai de conservation doit être un nombre entier supérieur ou égal à 1 jour.",
  });
}
    if (
      typeof name !== "string" ||
      !name.trim() ||
      typeof code !== "string" ||
      !code.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Le nom et le code de l'agence sont obligatoires.",
      });
    }

    const agency = await prisma.agency.create({
      data: {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        holdingPeriodDays: holdingPeriodDays ?? null,
        commissionRate: commissionRate ?? 15,
        conventionStartDate: conventionStartDate ? new Date(conventionStartDate) : null,
        conventionEndDate: conventionEndDate ? new Date(conventionEndDate) : null,
        compensationCeiling: compensationCeiling ?? null,
        city: typeof city === "string" && city.trim() ? city.trim() : null,
        address:
          typeof address === "string" && address.trim()
            ? address.trim()
            : null,
        phone: typeof phone === "string" && phone.trim() ? phone.trim() : null,
        email:
          typeof email === "string" && email.trim()
            ? email.trim().toLowerCase()
            : null,
      },
    });
    await recordAuditLog({
  userId: req.user?.userId,
  action: "AGENCY_CREATED",
  entity: "Agency",
  entityId: agency.id,
  details: `Agence créée : ${agency.name} (${agency.code})`,
});

    return res.status(201).json({
      success: true,
      message: "Agence créée avec succès.",
      agency,
    });
  } catch (error) {
    return handleError(error, res);
  }
});

// List agencies with optional search and active-status filter
router.get("/", authorize("ADMIN", "COORDINATOR", "PARTNER"), async (req: AuthenticatedRequest, res) => {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const activeParam = req.query.active;
    let isActive: boolean | undefined;

    if (activeParam === "true") isActive = true;
    else if (activeParam === "false") isActive = false;
    else if (activeParam !== undefined) {
      return res.status(400).json({
        success: false,
        message: "Le filtre active doit être true ou false.",
      });
    }

    const user = req.user!;
    const agencyScope = user.role === "PARTNER" ? { id: user.agencyId ?? "__NONE__" } : {};

    const agencies = await prisma.agency.findMany({
      where: {
        ...agencyScope,
        ...(isActive !== undefined ? { isActive } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: "insensitive" } },
                { code: { contains: search, mode: "insensitive" } },
                { city: { contains: search, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: { name: "asc" },
      include: { _count: { select: { parcels: true } } },
    });

    if (user.role === "PARTNER" && (!user.agencyId || agencies.length === 0)) {
      return res.status(403).json({
        success: false,
        message: "Ce compte partenaire n'est associé à aucune agence valide.",
      });
    }

    return res.status(200).json({
      success: true,
      count: agencies.length,
      agencies,
    });
  } catch (error) {
    return handleError(error, res);
  }
});


router.get("/:id/statement/monthly", authorize("ADMIN", "COORDINATOR", "PARTNER"), async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id);
    const month = typeof req.query.month === "string"
      ? req.query.month
      : new Date().toISOString().slice(0, 7);

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({
        success: false,
        message: "Le mois doit être au format YYYY-MM.",
      });
    }

    const startDate = new Date(`${month}-01T00:00:00.000Z`);
    const endDate = new Date(Date.UTC(
      startDate.getUTCFullYear(),
      startDate.getUTCMonth() + 1,
      1
    ));

    const agency = await prisma.agency.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        code: true,
        commissionRate: true,
      },
    });

    if (!agency) {
      return res.status(404).json({
        success: false,
        message: "Agence introuvable.",
      });
    }

    if (req.user?.role === "PARTNER" && req.user.agencyId !== agency.id) {
      return res.status(403).json({
        success: false,
        message: "Vous ne pouvez consulter que le relevé de votre agence.",
      });
    }

    const parcels = await prisma.parcel.findMany({
      where: {
        agencyId: id,
        status: "DELIVERED",
        deliveredAt: {
          gte: startDate,
          lt: endDate,
        },
      },
      select: {
        id: true,
        trackingNumber: true,
        recipientName: true,
        recipientPhone: true,
        deliveryFee: true,
        deliveredAt: true,
      },
      orderBy: { deliveredAt: "desc" },
    });

    const totalDeliveryFees = parcels.reduce(
      (sum, parcel) => sum + (parcel.deliveryFee ?? 0),
      0
    );

    const commissionAmount =
      Math.round(totalDeliveryFees * (agency.commissionRate / 100));

    return res.status(200).json({
      success: true,
      statement: {
        period: month,
        agency,
        totalDeliveredParcels: parcels.length,
        totalDeliveryFees,
        commissionRate: agency.commissionRate,
        commissionAmount,
        parcels,
      },
    });
  } catch (error) {
    return handleError(error, res);
  }
});
router.get("/:id/report", authorize("ADMIN", "COORDINATOR", "PARTNER"), async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id);
    const dateParam = typeof req.query.date === "string" ? req.query.date : new Date().toISOString().slice(0, 10);
    const reportDate = new Date(dateParam);

    if (Number.isNaN(reportDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "La date du rapport est invalide.",
      });
    }

    const agency = await prisma.agency.findUnique({
      where: { id },
      select: { id: true, name: true, code: true, isActive: true, holdingPeriodDays: true, commissionRate: true },
    });

    if (!agency) {
      return res.status(404).json({
        success: false,
        message: "Agence introuvable.",
      });
    }

    if (req.user?.role === "PARTNER" && req.user.agencyId !== agency.id) {
      return res.status(403).json({
        success: false,
        message: "Vous ne pouvez consulter que les colis de votre agence.",
      });
    }

    const startOfDay = new Date(reportDate);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(reportDate);
    endOfDay.setHours(23, 59, 59, 999);

    const parcels = await prisma.parcel.findMany({
      where: {
        agencyId: id,
        createdAt: {
          gte: startOfDay,
          lte: endOfDay,
        },
      },
      select: {
        id: true,
        trackingNumber: true,
        recipientName: true,
        recipientPhone: true,
        status: true,
        deliveryFee: true,
        createdAt: true,
        deliveredAt: true,
        assignedCourier: {
          select: { fullName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return res.status(200).json(getAgencyReportPayload(agency, reportDate, parcels));
  } catch (error) {
    return handleError(error, res);
  }
});

router.get("/:id/report/daily", authorize("ADMIN", "COORDINATOR", "PARTNER"), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const dateParam = typeof req.query.date === "string" ? req.query.date : new Date().toISOString().slice(0, 10);

  return res.redirect(307, `/api/agencies/${id}/report?date=${encodeURIComponent(dateParam)}`);
});

// View one agency and its most recent parcels
router.get("/:id", authorize("ADMIN", "COORDINATOR", "PARTNER"), async (req: AuthenticatedRequest, res) => {
  try {
    const requestAgencyId = String(req.params.id);

    if (req.user?.role === "PARTNER" && req.user.agencyId !== requestAgencyId) {
      return res.status(403).json({
        success: false,
        message: "Vous ne pouvez consulter que les colis de votre agence.",
      });
    }

    const agency = await prisma.agency.findUnique({
      where: { id: requestAgencyId },
      include: {
        _count: { select: { parcels: true } },
        parcels: {
          orderBy: { createdAt: "desc" },
          take: 20,
          select: {
            id: true,
            trackingNumber: true,
            recipientName: true,
            recipientPhone: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!agency) {
      return res.status(404).json({
        success: false,
        message: "Agence introuvable.",
      });
    }

    return res.status(200).json({ success: true, agency });
  } catch (error) {
    return handleError(error, res);
  }
});

// Update an agency
router.patch("/:id", authorize("ADMIN", "COORDINATOR"), async (req: AuthenticatedRequest, res) => {
  try {
    const id = String(req.params.id);

if (!id.trim()) {
  return res.status(400).json({
    success: false,
    message: "Un identifiant d'agence valide est requis.",
  });
}
    const {
  name,
  code,
  city,
  address,
  phone,
  email,
  isActive,
  holdingPeriodDays,
  commissionRate,
  conventionStartDate,
  conventionEndDate,
  compensationCeiling,
} = req.body;
    const data: Prisma.AgencyUpdateInput = {};
    if (holdingPeriodDays !== undefined) {
  if (
    holdingPeriodDays !== null &&
    (!Number.isInteger(holdingPeriodDays) || holdingPeriodDays < 1)
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Le délai de conservation doit être un nombre entier supérieur ou égal à 1 jour, ou null.",
    });
  }

  data.holdingPeriodDays = holdingPeriodDays;
}

if (commissionRate !== undefined) {
  if (typeof commissionRate !== "number" || !Number.isFinite(commissionRate) || commissionRate < 0 || commissionRate > 100) {
    return res.status(400).json({ success: false, message: "La commission doit �tre comprise entre 0 et 100 %." });
  }
  data.commissionRate = commissionRate;
}

if (conventionStartDate !== undefined) {
  const date = conventionStartDate ? new Date(conventionStartDate) : null;
  if (date && Number.isNaN(date.getTime())) {
    return res.status(400).json({ success: false, message: "La date de d�but de convention est invalide." });
  }
  data.conventionStartDate = date;
}

if (conventionEndDate !== undefined) {
  const date = conventionEndDate ? new Date(conventionEndDate) : null;
  if (date && Number.isNaN(date.getTime())) {
    return res.status(400).json({ success: false, message: "La date de fin de convention est invalide." });
  }
  data.conventionEndDate = date;
}

if (compensationCeiling !== undefined) {
  if (compensationCeiling !== null && (!Number.isInteger(compensationCeiling) || compensationCeiling < 0)) {
    return res.status(400).json({ success: false, message: "Le plafond d'indemnisation doit �tre un entier positif ou nul." });
  }
  data.compensationCeiling = compensationCeiling;
}

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          success: false,
          message: "Le nom doit être un texte non vide.",
        });
      }
      data.name = name.trim();
    }

    if (code !== undefined) {
      if (typeof code !== "string" || !code.trim()) {
        return res.status(400).json({
          success: false,
          message: "Le code doit être un texte non vide.",
        });
      }
      data.code = code.trim().toUpperCase();
    }

    for (const field of ["city", "address", "phone", "email"] as const) {
      if (req.body[field] !== undefined) {
        const value = req.body[field];

        if (value !== null && typeof value !== "string") {
          return res.status(400).json({
            success: false,
            message: `${field} doit être un texte ou null.`,
          });
        }

        const normalized =
          typeof value === "string" ? value.trim() || null : null;

        if (field === "city") data.city = normalized;
        if (field === "address") data.address = normalized;
        if (field === "phone") data.phone = normalized;
        if (field === "email") {
          data.email = normalized ? normalized.toLowerCase() : null;
        }
      }
    }

    if (isActive !== undefined) {
      if (typeof isActive !== "boolean") {
        return res.status(400).json({
          success: false,
          message: "isActive doit être un booléen.",
        });
      }
      data.isActive = isActive;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Aucune information valide à modifier.",
      });
    }

    const agency = await prisma.agency.update({
      where: { id },
      data,
    });
await recordAuditLog({
  userId: req.user?.userId,
  action: "AGENCY_UPDATED",
  entity: "Agency",
  entityId: agency.id,
  details: `Informations de l'agence mises à jour : ${agency.name} (${agency.code})`,
});
    return res.status(200).json({
      success: true,
      message: "Agence mise à jour avec succès.",
      agency,
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    ) {
      return res.status(404).json({
        success: false,
        message: "Agence introuvable.",
      });
    }

    return handleError(error, res);
  }
});

export default router;
