import { Router, type Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";


const router = Router();

router.use(authenticate);

function isStaff(req: AuthenticatedRequest) {
  return req.user?.role === "ADMIN" || req.user?.role === "COORDINATOR";
}

function isCourier(req: AuthenticatedRequest) {
  return req.user?.role === "COURIER";
}
function handleError(error: unknown, res: Response) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  ) {
    return res.status(409).json({
      success: false,
      message: "Cet enregistrement existe dÃ©jÃ .",
    });
  }

  console.error("COD API error:", error);
  return res.status(500).json({
    success: false,
    message: "Une erreur inattendue s'est produite.",
  });
}

// Eligible delivered COD parcels not yet recorded in the collection journal
router.get("/eligible-parcels", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isStaff(req) && !isCourier(req)) {
      return res.status(403).json({ success: false, message: "Accès non autorisé." });
    }

    const parcels = await prisma.parcel.findMany({
      where: {
        ...(isCourier(req) ? { assignedCourierId: req.user!.userId } : {}),
        isCashOnDelivery: true,
        codAmount: { not: null },
        status: "DELIVERED",
        codCollection: null,
      },
      select: {
        id: true,
        trackingNumber: true,
        recipientName: true,
        recipientPhone: true,
        codAmount: true,
        assignedCourier: {
          select: { id: true, fullName: true },
        },
      },
      orderBy: { deliveredAt: "desc" },
    });

    return res.json({ success: true, parcels });
  } catch (error) {
    return handleError(error, res);
  }
});

// Active couriers
router.get("/couriers", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isStaff(req)) {
      return res.status(403).json({ success: false, message: "Accès réservé au personnel." });
    }

    const couriers = await prisma.user.findMany({
      where: { role: "COURIER", isActive: true },
      select: { id: true, fullName: true, phone: true },
      orderBy: { fullName: "asc" },
    });

    return res.json({ success: true, couriers });
  } catch (error) {
    return handleError(error, res);
  }
});
// Collection journal
router.get("/collections", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isStaff(req) && !isCourier(req)) {
      return res.status(403).json({ success: false, message: "Accès non autorisé." });
    }

    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const courierId =
      typeof req.query.courierId === "string" ? req.query.courierId : undefined;

    const collections = await prisma.cODCollection.findMany({
      where: isCourier(req)
        ? { courierId: req.user!.userId }
        : {
            ...(status ? { status: status as any } : {}),
            ...(courierId ? { courierId } : {}),
          },
      include: {
        parcel: {
          select: {
            id: true,
            trackingNumber: true,
            recipientName: true,
            recipientPhone: true,
            codAmount: true,
          },
        },
        courier: { select: { id: true, fullName: true, phone: true } },
        handover: { select: { id: true, reference: true, reconciled: true } },
      },
      orderBy: { collectedAt: "desc" },
    });

    return res.json({ success: true, collections });
  } catch (error) {
    return handleError(error, res);
  }
});

// Record money actually collected by a courier
router.post("/collections", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { parcelId, courierId, collectedAmount, method, notes } = req.body;
    const effectiveCourierId = isCourier(req) ? req.user!.userId : courierId;

    if (!isStaff(req) && !isCourier(req)) {
      return res.status(403).json({ success: false, message: "Accès non autorisé." });
    }

    if (
      typeof parcelId !== "string" ||
      typeof effectiveCourierId !== "string" ||
      !Number.isInteger(collectedAmount) ||
      collectedAmount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Colis, coursier et montant collectÃ© valides requis.",
      });
    }

    if (!["CASH", "MOBILE_MONEY", "OTHER"].includes(method ?? "CASH")) {
      return res.status(400).json({
        success: false,
        message: "Mode d'encaissement invalide.",
      });
    }

    const [parcel, courier] = await Promise.all([
      prisma.parcel.findUnique({
        where: { id: parcelId },
        select: {
          id: true,
          trackingNumber: true,
          isCashOnDelivery: true,
          codAmount: true,
          status: true,
          assignedCourierId: true,
        },
      }),
      prisma.user.findUnique({
        where: { id: effectiveCourierId },
        select: { id: true, role: true, isActive: true },
      }),
    ]);

    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: "Colis introuvable.",
      });
    }

    if (!parcel.isCashOnDelivery || parcel.codAmount === null) {
      return res.status(400).json({
        success: false,
        message: "Ce colis n'a pas de montant COD configurÃ©.",
      });
    }

    if (parcel.status !== "DELIVERED") {
      return res.status(400).json({
        success: false,
        message: "Seuls les colis livrÃ©s peuvent Ãªtre enregistrÃ©s comme encaissÃ©s.",
      });
    }

    if (isCourier(req) && parcel.assignedCourierId !== req.user!.userId) {
      return res.status(403).json({
        success: false,
        message: "Ce colis ne vous est pas attribué.",
      });
    }

    if (!courier || courier.role !== "COURIER" || !courier.isActive) {
      return res.status(400).json({
        success: false,
        message: "Coursier invalide ou inactif.",
      });
    }

    const collection = await prisma.cODCollection.create({
      data: {
        parcelId,
        courierId: effectiveCourierId,
        expectedAmount: parcel.codAmount,
        collectedAmount,
        method: method ?? "CASH",
        notes: typeof notes === "string" ? notes : null,
      },
      include: {
        parcel: { select: { trackingNumber: true, recipientName: true } },
        courier: { select: { fullName: true } },
      },
    });

    return res.status(201).json({
      success: true,
      message: "Encaissement enregistrÃ©.",
      collection,
    });
  } catch (error) {
    return handleError(error, res);
  }
});

// Courier hands collected money over to an authorized staff member
router.post("/handovers", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isStaff(req)) {
      return res.status(403).json({ success: false, message: "Opération réservée au personnel." });
    }

    const { courierId, collectionIds, actualAmount, notes } = req.body;
    const receivedById = req.user?.userId;

    if (
      !receivedById ||
      typeof courierId !== "string" ||
      !Array.isArray(collectionIds) ||
      collectionIds.length === 0 ||
      !collectionIds.every((id: unknown) => typeof id === "string") ||
      !Number.isInteger(actualAmount) ||
      actualAmount < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Coursier, encaissements et montant remis valides requis.",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      const collections = await tx.cODCollection.findMany({
        where: {
          id: { in: collectionIds },
          courierId,
          status: "COLLECTED",
          handoverId: null,
        },
      });

      if (collections.length !== collectionIds.length) {
        throw new Error("INVALID_COLLECTIONS");
      }

      const expectedAmount = collections.reduce(
        (sum, item) => sum + item.collectedAmount,
        0
      );

      const handover = await tx.cODHandover.create({
        data: {
          courierId,
          receivedById,
          expectedAmount,
          actualAmount,
          discrepancy: actualAmount - expectedAmount,
          notes: typeof notes === "string" ? notes : null,
        },
      });

      await tx.cODCollection.updateMany({
        where: {
          id: { in: collectionIds },
          status: "COLLECTED",
          handoverId: null,
        },
        data: {
          status: "HANDED_OVER",
          handoverId: handover.id,
        },
      });

      return handover;
    });

    return res.status(201).json({
      success: true,
      message: "Remise enregistrÃ©e.",
      handover: result,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "INVALID_COLLECTIONS") {
      return res.status(409).json({
        success: false,
        message: "Certains encaissements sont dÃ©jÃ  remis ou invalides.",
      });
    }
    return handleError(error, res);
  }
});

// Handover journal
router.get("/handovers", async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!isStaff(req)) {
      return res.status(403).json({ success: false, message: "Opération réservée au personnel." });
    }

    const handovers = await prisma.cODHandover.findMany({
      include: {
        courier: { select: { id: true, fullName: true } },
        receivedBy: { select: { id: true, fullName: true } },
        reconciledBy: { select: { id: true, fullName: true } },
        collections: {
          include: {
            parcel: { select: { trackingNumber: true, recipientName: true } },
          },
        },
      },
      orderBy: { handedOverAt: "desc" },
    });

    return res.json({ success: true, handovers });
  } catch (error) {
    return handleError(error, res);
  }
});

// Reconcile a handover
router.post(
  "/handovers/:id/reconcile",
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!isStaff(req)) {
        return res.status(403).json({ success: false, message: "Opération réservée au personnel." });
      }

      const reconciledById = req.user?.userId;
      if (!reconciledById) {
        return res.status(401).json({
          success: false,
          message: "Utilisateur non authentifiÃ©.",
        });
      }

      const handover = await prisma.cODHandover.findUnique({
        where: { id: String(req.params.id) },
      });

      if (!handover) {
        return res.status(404).json({
          success: false,
          message: "Remise introuvable.",
        });
      }

      if (handover.reconciled) {
        return res.status(409).json({
          success: false,
          message: "Cette remise a dÃ©jÃ  Ã©tÃ© rapprochÃ©e.",
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const updated = await tx.cODHandover.update({
          where: { id: handover.id },
          data: {
            reconciled: true,
            reconciledAt: new Date(),
            reconciledById,
          },
        });

        await tx.cODCollection.updateMany({
          where: { handoverId: handover.id },
          data: {
            status:
              handover.discrepancy === 0 ? "RECONCILED" : "DISPUTED",
          },
        });

        return updated;
      });

      return res.json({
        success: true,
        message:
          handover.discrepancy === 0
            ? "Rapprochement effectuÃ©."
            : "Rapprochement effectuÃ© avec un Ã©cart Ã  examiner.",
        handover: result,
      });
    } catch (error) {
      return handleError(error, res);
    }
  }
);

export default router;

