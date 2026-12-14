
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { recordAuditLog } from "../lib/audit.js";

const router = Router();

const TOUR_STATUSES = [
  "PLANNED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

type TourStatusValue = (typeof TOUR_STATUSES)[number];

const isManager = (req: AuthenticatedRequest) =>
  req.user?.role === "ADMIN" || req.user?.role === "COORDINATOR";

const canAccessTour = (
  req: AuthenticatedRequest,
  courierId: string
) => isManager(req) || req.user?.userId === courierId;

const makeTourReference = () => {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `TOUR-${date}-${suffix}`;
};
function getRouteParam(
  value: string | string[] | undefined
): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

router.use(authenticate);

/**
 * GET /api/tours
 * Managers see all tours. Couriers see only their own tours.
 */
router.get(
  "/",
  authorize("ADMIN", "COORDINATOR", "COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
      const status = req.query.status
        ? String(req.query.status)
        : undefined;

      if (
        status &&
        !TOUR_STATUSES.includes(status as TourStatusValue)
      ) {
        res.status(400).json({
          success: false,
          message: "Statut de tournÃ©e invalide.",
        });
        return;
      }

      const where = {
        ...(req.user?.role === "COURIER"
          ? { courierId: req.user.userId }
          : {}),
        ...(req.query.courierId && isManager(req)
          ? { courierId: String(req.query.courierId) }
          : {}),
        ...(status ? { status: status as TourStatusValue } : {}),
        ...(req.query.date
          ? {
              plannedDate: {
                gte: new Date(`${String(req.query.date)}T00:00:00.000Z`),
                lt: new Date(
                  new Date(`${String(req.query.date)}T00:00:00.000Z`).getTime() +
                    24 * 60 * 60 * 1000
                ),
              },
            }
          : {}),
      };

      const [total, tours] = await Promise.all([
        prisma.tour.count({ where }),
        prisma.tour.findMany({
          where,
          include: {
            courier: {
              select: { id: true, role: true, isActive: true },
            },
            _count: { select: { parcels: true } },
          },
          orderBy: [{ plannedDate: "desc" }, { createdAt: "desc" }],
          skip: (page - 1) * limit,
          take: limit,
        }),
      ]);

      res.json({
        success: true,
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        tours,
      });
    } catch (error) {
      console.error("Erreur lors de la rÃ©cupÃ©ration des tournÃ©es :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©cupÃ©rer les tournÃ©es.",
      });
    }
  }
);

/**
 * GET /api/tours/:id
 * Get a tour and its parcels in stop order.
 */
router.get(
  "/:id",
  authorize("ADMIN", "COORDINATOR", "COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
        include: {
          courier: {
            select: { id: true, role: true, isActive: true },
          },
          createdBy: {
            select: { id: true, role: true },
          },
          parcels: {
            orderBy: { stopOrder: "asc" },
            include: { parcel: true },
          },
        },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (!canAccessTour(req, tour.courierId)) {
        res.status(403).json({
          success: false,
          message: "Vous ne pouvez pas consulter cette tournÃ©e.",
        });
        return;
      }

      res.json({ success: true, tour });
    } catch (error) {
      console.error("Erreur lors de la rÃ©cupÃ©ration de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©cupÃ©rer cette tournÃ©e.",
      });
    }
  }
);

/**
 * POST /api/tours
 * Create a planned tour for an active courier.
 * Body: { courierId, plannedDate, notes? }
 */
router.post(
  "/",
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { courierId, plannedDate, notes } = req.body ?? {};

      if (
        typeof courierId !== "string" ||
        typeof plannedDate !== "string" ||
        !courierId.trim()
      ) {
        res.status(400).json({
          success: false,
          message: "Le coursier et la date prÃ©vue sont obligatoires.",
        });
        return;
      }

      const parsedDate = new Date(plannedDate);

      if (Number.isNaN(parsedDate.getTime())) {
        res.status(400).json({
          success: false,
          message: "La date prÃ©vue est invalide.",
        });
        return;
      }

      const courier = await prisma.user.findUnique({
        where: { id: courierId },
        select: { id: true, role: true, isActive: true },
      });

      if (
        !courier ||
        courier.role !== "COURIER" ||
        !courier.isActive
      ) {
        res.status(400).json({
          success: false,
          message: "Le coursier sÃ©lectionnÃ© est introuvable ou inactif.",
        });
        return;
      }

      const tour = await prisma.tour.create({
        data: {
          reference: makeTourReference(),
          plannedDate: parsedDate,
          notes: typeof notes === "string" ? notes.trim() || null : null,
          courierId,
          createdById: req.user!.userId,
        },
        include: {
          courier: {
            select: { id: true, role: true, isActive: true },
          },
        },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_CREATED",
        entity: "Tour",
        entityId: tour.id,
        details: `TournÃ©e ${tour.reference} crÃ©Ã©e pour le coursier ${courierId}.`,
      });

      res.status(201).json({
        success: true,
        message: "TournÃ©e crÃ©Ã©e avec succÃ¨s.",
        tour,
      });
    } catch (error) {
      console.error("Erreur lors de la crÃ©ation de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de crÃ©er la tournÃ©e.",
      });
    }
  }
);

/**
 * POST /api/tours/:id/parcels
 * Body: { parcelIds: string[] }
 *
 * Parcels must already be assigned to the tour's courier.
 */
router.post(
  "/:id/parcels",
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const rawIds = req.body?.parcelIds;

      if (
        !Array.isArray(rawIds) ||
        rawIds.length === 0 ||
        !rawIds.every((id: unknown) => typeof id === "string" && id.trim())
      ) {
        res.status(400).json({
          success: false,
          message: "Fournissez une liste valide de rÃ©fÃ©rences de colis.",
        });
        return;
      }

      const parcelIds = [...new Set(rawIds as string[])];

      const result = await prisma.$transaction(async (tx) => {
        const tour = await tx.tour.findUnique({
          where: { id: getRouteParam(req.params.id) },
        });

        if (!tour) {
          throw new Error("TOUR_NOT_FOUND");
        }

        if (tour.status !== "PLANNED") {
          throw new Error("TOUR_NOT_PLANNED");
        }

        const parcels = await tx.parcel.findMany({
          where: { id: { in: parcelIds } },
          select: {
            id: true,
            status: true,
            assignedCourierId: true,
          },
        });

        if (parcels.length !== parcelIds.length) {
          throw new Error("PARCEL_NOT_FOUND");
        }

        for (const parcel of parcels) {
          if (
            parcel.status !== "AWAITING_DELIVERY" &&
            parcel.status !== "DELIVERY_FAILED"
          ) {
            throw new Error("PARCEL_STATUS_INVALID");
          }

          if (parcel.assignedCourierId !== tour.courierId) {
            throw new Error("PARCEL_COURIER_MISMATCH");
          }
        }

        const activeAssignments = await tx.tourParcel.findMany({
          where: {
            parcelId: { in: parcelIds },
            tour: {
              status: { in: ["PLANNED", "IN_PROGRESS"] },
            },
          },
          select: { parcelId: true },
        });

        if (activeAssignments.length > 0) {
          throw new Error("PARCEL_ALREADY_IN_ACTIVE_TOUR");
        }

        const existingCount = await tx.tourParcel.count({
          where: { tourId: tour.id },
        });

        await tx.tourParcel.createMany({
          data: parcelIds.map((parcelId, index) => ({
            tourId: tour.id,
            parcelId,
            stopOrder: existingCount + index + 1,
          })),
        });

        return tx.tour.findUnique({
          where: { id: tour.id },
          include: {
            parcels: {
              orderBy: { stopOrder: "asc" },
              include: { parcel: true },
            },
          },
        });
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_PARCELS_ADDED",
        entity: "Tour",
        entityId: getRouteParam(req.params.id),
        details: `${parcelIds.length} colis ajoutÃ©(s) Ã  la tournÃ©e.`,
      });

      res.status(200).json({
        success: true,
        message: "Colis ajoutÃ©s Ã  la tournÃ©e.",
        tour: result,
      });
    } catch (error) {
      const code = error instanceof Error ? error.message : "";

      const errors: Record<string, [number, string]> = {
        TOUR_NOT_FOUND: [404, "TournÃ©e introuvable."],
        TOUR_NOT_PLANNED: [400, "Seule une tournÃ©e planifiÃ©e peut Ãªtre modifiÃ©e."],
        PARCEL_NOT_FOUND: [404, "Un ou plusieurs colis sont introuvables."],
        PARCEL_STATUS_INVALID: [
          400,
          "Chaque colis doit Ãªtre en attente de livraison ou en Ã©chec de livraison.",
        ],
        PARCEL_COURIER_MISMATCH: [
          400,
          "Tous les colis doivent dÃ©jÃ  Ãªtre affectÃ©s au coursier de cette tournÃ©e.",
        ],
        PARCEL_ALREADY_IN_ACTIVE_TOUR: [
          409,
          "Un ou plusieurs colis appartiennent dÃ©jÃ  Ã  une tournÃ©e active.",
        ],
      };

      if (errors[code]) {
        res.status(errors[code][0]).json({
          success: false,
          message: errors[code][1],
        });
        return;
      }

      console.error("Erreur lors de l'ajout des colis Ã  la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible d'ajouter les colis Ã  la tournÃ©e.",
      });
    }
  }
);

/**
 * PATCH /api/tours/:id/parcels/reorder
 * Body: { parcelIds: string[] } in the desired order.
 */
router.patch(
  "/:id/parcels/reorder",
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const parcelIds = req.body?.parcelIds;

      if (
        !Array.isArray(parcelIds) ||
        !parcelIds.every((id: unknown) => typeof id === "string") ||
        new Set(parcelIds).size !== parcelIds.length
      ) {
        res.status(400).json({
          success: false,
          message: "La liste ordonnÃ©e des colis est invalide.",
        });
        return;
      }

      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
        include: { parcels: true },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (tour.status !== "PLANNED") {
        res.status(400).json({
          success: false,
          message: "Seule une tournÃ©e planifiÃ©e peut Ãªtre rÃ©organisÃ©e.",
        });
        return;
      }

      const currentIds = tour.parcels.map((item) => item.parcelId);

      if (
        parcelIds.length !== currentIds.length ||
        !currentIds.every((id) => parcelIds.includes(id))
      ) {
        res.status(400).json({
          success: false,
          message: "La liste doit contenir exactement les colis de cette tournÃ©e.",
        });
        return;
      }

      await prisma.$transaction(async (tx) => {
        for (let i = 0; i < parcelIds.length; i++) {
          const assignment = tour.parcels.find(
            (item) => item.parcelId === parcelIds[i]
          )!;

          await tx.tourParcel.update({
            where: { id: assignment.id },
            data: { stopOrder: -(i + 1) },
          });
        }

        for (let i = 0; i < parcelIds.length; i++) {
          await tx.tourParcel.update({
            where: {
              tourId_parcelId: {
                tourId: tour.id,
                parcelId: parcelIds[i],
              },
            },
            data: { stopOrder: i + 1 },
          });
        }
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_REORDERED",
        entity: "Tour",
        entityId: tour.id,
        details: "Ordre des arrÃªts de la tournÃ©e modifiÃ©.",
      });

      res.json({
        success: true,
        message: "Ordre des arrÃªts mis Ã  jour.",
      });
    } catch (error) {
      console.error("Erreur lors de la rÃ©organisation de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©organiser les arrÃªts.",
      });
    }
  }
);

/**
 * DELETE /api/tours/:id/parcels/:parcelId
 * Remove a parcel from a planned tour.
 */
router.delete(
  "/:id/parcels/:parcelId",
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (tour.status !== "PLANNED") {
        res.status(400).json({
          success: false,
          message: "Seule une tournÃ©e planifiÃ©e peut Ãªtre modifiÃ©e.",
        });
        return;
      }

      const assignment = await prisma.tourParcel.findUnique({
        where: {
          tourId_parcelId: {
            tourId: tour.id,
            parcelId: getRouteParam(req.params.parcelId),
          },
        },
      });

      if (!assignment) {
        res.status(404).json({
          success: false,
          message: "Ce colis ne figure pas dans cette tournÃ©e.",
        });
        return;
      }

      await prisma.tourParcel.delete({
        where: { id: assignment.id },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_PARCEL_REMOVED",
        entity: "Tour",
        entityId: tour.id,
        details: `Colis ${getRouteParam(req.params.parcelId)} retirÃ© de la tournÃ©e.`,
      });

      res.json({
        success: true,
        message: "Colis retirÃ© de la tournÃ©e.",
      });
    } catch (error) {
      console.error("Erreur lors du retrait du colis :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de retirer ce colis.",
      });
    }
  }
);

/**
 * PATCH /api/tours/:id/start
 * Managers or the assigned courier can start a planned tour.
 */
router.patch(
  "/:id/start",
  authorize("ADMIN", "COORDINATOR", "COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
        include: { _count: { select: { parcels: true } } },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (!canAccessTour(req, tour.courierId)) {
        res.status(403).json({
          success: false,
          message: "Vous ne pouvez pas dÃ©marrer cette tournÃ©e.",
        });
        return;
      }

      if (tour.status !== "PLANNED") {
        res.status(400).json({
          success: false,
          message: "Cette tournÃ©e n'est pas planifiÃ©e.",
        });
        return;
      }

      if (tour._count.parcels === 0) {
        res.status(400).json({
          success: false,
          message: "Ajoutez au moins un colis avant de dÃ©marrer la tournÃ©e.",
        });
        return;
      }

      const updated = await prisma.tour.update({
        where: { id: tour.id },
        data: {
          status: "IN_PROGRESS",
          startedAt: new Date(),
        },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_STARTED",
        entity: "Tour",
        entityId: tour.id,
        details: `TournÃ©e ${tour.reference} dÃ©marrÃ©e.`,
      });

      res.json({
        success: true,
        message: "TournÃ©e dÃ©marrÃ©e.",
        tour: updated,
      });
    } catch (error) {
      console.error("Erreur lors du dÃ©marrage de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de dÃ©marrer la tournÃ©e.",
      });
    }
  }
);

/**
 * PATCH /api/tours/:id/complete
 * Completing a tour does not change individual parcel statuses.
 */
router.patch(
  "/:id/complete",
  authorize("ADMIN", "COORDINATOR", "COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (!canAccessTour(req, tour.courierId)) {
        res.status(403).json({
          success: false,
          message: "Vous ne pouvez pas terminer cette tournÃ©e.",
        });
        return;
      }

      if (tour.status !== "IN_PROGRESS") {
        res.status(400).json({
          success: false,
          message: "Seule une tournÃ©e en cours peut Ãªtre terminÃ©e.",
        });
        return;
      }

      const updated = await prisma.tour.update({
        where: { id: tour.id },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
        },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_COMPLETED",
        entity: "Tour",
        entityId: tour.id,
        details: `TournÃ©e ${tour.reference} terminÃ©e.`,
      });

      res.json({
        success: true,
        message: "TournÃ©e terminÃ©e.",
        tour: updated,
      });
    } catch (error) {
      console.error("Erreur lors de la clÃ´ture de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible de terminer la tournÃ©e.",
      });
    }
  }
);

/**
 * PATCH /api/tours/:id/cancel
 * Only a planned tour can be cancelled.
 */
router.patch(
  "/:id/cancel",
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const tour = await prisma.tour.findUnique({
        where: { id: getRouteParam(req.params.id) },
      });

      if (!tour) {
        res.status(404).json({
          success: false,
          message: "TournÃ©e introuvable.",
        });
        return;
      }

      if (tour.status !== "PLANNED") {
        res.status(400).json({
          success: false,
          message: "Seule une tournÃ©e planifiÃ©e peut Ãªtre annulÃ©e.",
        });
        return;
      }

      const updated = await prisma.tour.update({
        where: { id: tour.id },
        data: { status: "CANCELLED" },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "TOUR_CANCELLED",
        entity: "Tour",
        entityId: tour.id,
        details: `TournÃ©e ${tour.reference} annulÃ©e.`,
      });

      res.json({
        success: true,
        message: "TournÃ©e annulÃ©e.",
        tour: updated,
      });
    } catch (error) {
      console.error("Erreur lors de l'annulation de la tournÃ©e :", error);
      res.status(500).json({
        success: false,
        message: "Impossible d'annuler la tournÃ©e.",
      });
    }
  }
);

export default router;

