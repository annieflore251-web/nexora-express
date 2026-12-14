
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { stringify } from "csv-stringify/sync";


const router = Router();

// ======================================================

// ======================================================
// MONTHLY DELIVERY REVENUE
// GET /api/dashboard/revenue
// Based on delivery fees of delivered parcels, not cash collected.
// ======================================================

router.get(
  "/revenue",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const now = new Date();

      const startOfMonth = new Date(
        now.getFullYear(),
        now.getMonth(),
        1
      );

      const startOfPreviousMonth = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        1
      );

      const previousMonthLastDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        0
      ).getDate();

      const previousCutoffDay = Math.min(
        now.getDate(),
        previousMonthLastDay
      );

      const endOfPreviousPeriod = new Date(
        now.getFullYear(),
        now.getMonth() - 1,
        previousCutoffDay + 1
      );

      const startOfSeries = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() - 13
      );

      const [currentMonth, previousMonth, recentDeliveries] =
        await Promise.all([
          prisma.parcel.aggregate({
            where: {
              status: "DELIVERED",
              deliveredAt: {
                gte: startOfMonth,
                lte: now,
              },
            },
            _sum: { deliveryFee: true },
            _avg: { deliveryFee: true },
          }),

          prisma.parcel.aggregate({
            where: {
              status: "DELIVERED",
              deliveredAt: {
                gte: startOfPreviousMonth,
                lt: endOfPreviousPeriod,
              },
            },
            _sum: { deliveryFee: true },
          }),

          prisma.parcel.findMany({
            where: {
              status: "DELIVERED",
              deliveredAt: {
                gte: startOfSeries,
                lte: now,
              },
            },
            select: {
              deliveryFee: true,
              deliveredAt: true,
            },
          }),
        ]);

      const dailyTotals = new Map<string, number>();

      const dateKey = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

      for (const parcel of recentDeliveries) {
        if (!parcel.deliveredAt) continue;

        const key = dateKey(parcel.deliveredAt);
        dailyTotals.set(
          key,
          (dailyTotals.get(key) ?? 0) + (parcel.deliveryFee ?? 0)
        );
      }

      const series = Array.from({ length: 14 }, (_, index) => {
        const date = new Date(startOfSeries);
        date.setDate(date.getDate() + index);
        const day = dateKey(date);

        return {
          day,
          revenue: dailyTotals.get(day) ?? 0,
        };
      });

      return res.status(200).json({
        success: true,
        revenue: {
          monthToDate: currentMonth._sum.deliveryFee ?? 0,
          previousMonthToDate: previousMonth._sum.deliveryFee ?? 0,
          averageTicket: Math.round(currentMonth._avg.deliveryFee ?? 0),
          series,
        },
      });
    } catch (error) {
      console.error("Erreur lors du calcul des revenus :", error);

      return res.status(500).json({
        success: false,
        message: "Impossible de calculer les revenus.",
      });
    }
  }
);
// DASHBOARD STATISTICS
// GET /api/dashboard/stats
// ======================================================

router.get(
  "/stats",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const [totalParcels, statusCounts] = await Promise.all([
        prisma.parcel.count(),
        prisma.parcel.groupBy({
          by: ["status"],
          _count: {
            _all: true,
          },
        }),
      ]);

      const parcelsByStatus = {
        RECEIVED: 0,
        REGISTERED: 0,
        AWAITING_DELIVERY: 0,
        OUT_FOR_DELIVERY: 0,
        DELIVERED: 0,
        DELIVERY_FAILED: 0,
        RETURNED: 0,
      };

      for (const item of statusCounts) {
        parcelsByStatus[item.status] = item._count._all;
      }

      return res.status(200).json({
        success: true,
        message: "Statistiques rÃƒÂ©cupÃƒÂ©rÃƒÂ©es avec succÃƒÂ¨s.",
        totalParcels,
        parcelsByStatus,
      });
    } catch (error) {
      console.error("Erreur lors du chargement des statistiques :", error);

      return res.status(500).json({
        success: false,
        message: "Impossible de rÃƒÂ©cupÃƒÂ©rer les statistiques.",
      });
    }
  }
);

// ======================================================
// PARCEL BREAKDOWN BY CITY
// GET /api/dashboard/city-breakdown
// ======================================================

router.get(
  "/city-breakdown",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const parcelGroups = await prisma.parcel.groupBy({
        by: ["agencyId"],
        _count: {
          _all: true,
        },
      });

      const agencyIds = parcelGroups
        .map((group) => group.agencyId)
        .filter((id): id is string => id !== null);

      const agencies = agencyIds.length
        ? await prisma.agency.findMany({
            where: {
              id: { in: agencyIds },
            },
            select: {
              id: true,
              city: true,
            },
          })
        : [];

      const agencyCityMap = new Map(
        agencies.map((agency) => [
          agency.id,
          agency.city || "Non renseignÃ©",
        ])
      );

      const cityCounts = new Map<string, number>();

      for (const group of parcelGroups) {
        const city = group.agencyId
          ? agencyCityMap.get(group.agencyId) ?? "Non renseignÃ©"
          : "Non renseignÃ©";

        cityCounts.set(
          city,
          (cityCounts.get(city) ?? 0) + group._count._all
        );
      }

      const cities = Array.from(cityCounts.entries())
        .map(([city, totalParcels]) => ({
          city,
          totalParcels,
        }))
        .sort((a, b) => b.totalParcels - a.totalParcels);

      return res.status(200).json({
        success: true,
        message: "RÃƒÂ©partition des colis par ville rÃƒÂ©cupÃƒÂ©rÃƒÂ©e avec succÃƒÂ¨s.",
        cities,
      });
    } catch (error) {
      console.error(
        "Erreur lors de la rÃƒÂ©partition des colis par ville :",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Impossible de rÃƒÂ©cupÃƒÂ©rer la rÃƒÂ©partition par ville.",
      });
    }
  }
);

// ======================================================
// DELIVERY REPORT
// GET /api/dashboard/delivery-report
// ======================================================

router.get(
  "/delivery-report",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const [
        delivered,
        failed,
        awaitingDelivery,
        outForDelivery,
      ] = await Promise.all([
        prisma.parcel.count({
          where: { status: "DELIVERED" },
        }),
        prisma.parcel.count({
          where: { status: "DELIVERY_FAILED" },
        }),
        prisma.parcel.count({
          where: { status: "AWAITING_DELIVERY" },
        }),
        prisma.parcel.count({
          where: { status: "OUT_FOR_DELIVERY" },
        }),
      ]);

      return res.status(200).json({
        success: true,
        message: "Rapport de livraison rÃƒÂ©cupÃƒÂ©rÃƒÂ© avec succÃƒÂ¨s.",
        report: {
          delivered,
          failed,
          awaitingDelivery,
          outForDelivery,
        },
      });
    } catch (error) {
      console.error("Erreur lors du rapport de livraison :", error);

      return res.status(500).json({
        success: false,
        message: "Impossible de gÃƒÂ©nÃƒÂ©rer le rapport de livraison.",
      });
    }
  }
);

// ======================================================
// EXPORT DELIVERY REPORT AS CSV
// GET /api/dashboard/delivery-report/export
// ======================================================

router.get(
  "/delivery-report/export",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (req, res) => {
    try {
      const startDate =
        typeof req.query.startDate === "string"
          ? new Date(req.query.startDate)
          : null;

      const endDate =
        typeof req.query.endDate === "string"
          ? new Date(req.query.endDate)
          : null;

      if (
        endDate &&
        typeof req.query.endDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(req.query.endDate)
      ) {
        endDate.setHours(23, 59, 59, 999);
      }

      if (
        (startDate && Number.isNaN(startDate.getTime())) ||
        (endDate && Number.isNaN(endDate.getTime()))
      ) {
        return res.status(400).json({
          success: false,
          message: "Format de date invalide.",
        });
      }

      if (startDate && endDate && startDate > endDate) {
        return res.status(400).json({
          success: false,
          message: "La date de dÃƒÂ©but doit prÃƒÂ©cÃƒÂ©der la date de fin.",
        });
      }

      const createdAt: { gte?: Date; lte?: Date } = {};

      if (startDate) createdAt.gte = startDate;
      if (endDate) createdAt.lte = endDate;

      const parcels = await prisma.parcel.findMany({
        where: Object.keys(createdAt).length ? { createdAt } : {},
        select: {
          trackingNumber: true,
          externalTrackingNumber: true,
          recipientName: true,
          recipientPhone: true,
          recipientAddress: true,
          deliveryZone: true,
          deliveryFee: true,
          status: true,
          createdAt: true,
          deliveredAt: true,
          preferredDeliveryDate: true,
          preferredTimeSlot: true,
          assignedCourier: {
            select: {
              fullName: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      });

      const csv = stringify(
        parcels.map((parcel) => ({
          trackingNumber: parcel.trackingNumber,
          externalTrackingNumber:
            parcel.externalTrackingNumber ?? "",
          recipientName: parcel.recipientName,
          recipientPhone: parcel.recipientPhone,
          recipientAddress: parcel.recipientAddress ?? "",
          deliveryZone: parcel.deliveryZone ?? "",
          deliveryFeeXAF: parcel.deliveryFee ?? "",
          status: parcel.status,
          registeredAt: parcel.createdAt.toISOString(),
          deliveredAt: parcel.deliveredAt?.toISOString() ?? "",
          preferredDeliveryDate:
            parcel.preferredDeliveryDate?.toISOString() ?? "",
          preferredTimeSlot: parcel.preferredTimeSlot ?? "",
          assignedCourier: parcel.assignedCourier?.fullName ?? "",
        })),
        { header: true }
      );

      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="nexora-delivery-report.csv"'
      );

      return res.status(200).send("\uFEFF" + csv);
    } catch (error) {
      console.error("Erreur lors de l'export du rapport :", error);

      return res.status(500).json({
        success: false,
        message: "Impossible d'exporter le rapport de livraison.",
      });
    }
  }
);

// ======================================================
// COURIER DAILY REPORT
// GET /api/dashboard/courier/:courierId/report
// ======================================================

router.get(
  "/courier/:courierId/report",
  authenticate,
  async (req: any, res) => {
    try {
      const courierId = req.params.courierId;
      const user = req.user;

      if (!courierId || !courierId.trim()) {
        return res.status(400).json({
          success: false,
          message: "Identifiant du livreur requis.",
        });
      }

      if (user.role === "COURIER" && user.userId !== courierId) {
        return res.status(403).json({
          success: false,
          message: "Vous ne pouvez consulter que votre propre rapport.",
        });
      }

      const courier = await prisma.user.findUnique({
        where: { id: courierId },
        select: {
          id: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      });

      if (!courier || courier.role !== "COURIER" || !courier.isActive) {
        return res.status(404).json({
          success: false,
          message: "Livreur introuvable ou inactif.",
        });
      }

      const dateParam =
        typeof req.query.date === "string"
          ? req.query.date
          : new Date().toISOString().slice(0, 10);

      const reportDate = new Date(dateParam);

      if (Number.isNaN(reportDate.getTime())) {
        return res.status(400).json({
          success: false,
          message: "La date du rapport est invalide.",
        });
      }

      const startOfDay = new Date(reportDate);
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date(reportDate);
      endOfDay.setHours(23, 59, 59, 999);

      const parcels = await prisma.parcel.findMany({
        where: {
          assignedCourierId: courierId,
          createdAt: {
            gte: startOfDay,
            lte: endOfDay,
          },
        },
        select: {
          id: true,
          status: true,
          deliveryFee: true,
          createdAt: true,
          deliveredAt: true,
          recipientName: true,
          recipientPhone: true,
        },
      });

      const delivered = parcels.filter(
        (parcel) => parcel.status === "DELIVERED"
      ).length;

      const failed = parcels.filter(
        (parcel) => parcel.status === "DELIVERY_FAILED"
      ).length;

      const inProgress = parcels.filter((parcel) =>
        ["AWAITING_DELIVERY", "OUT_FOR_DELIVERY"].includes(parcel.status)
      ).length;

      const revenue = parcels.reduce(
        (sum, parcel) => sum + (parcel.deliveryFee ?? 0),
        0
      );

      return res.status(200).json({
        success: true,
        courier: {
          id: courier.id,
          fullName: courier.fullName,
        },
        date: reportDate.toISOString(),
        summary: {
          totalParcels: parcels.length,
          delivered,
          failed,
          inProgress,
          revenue,
        },
        parcels,
      });
    } catch (error) {
      console.error(
        "Erreur lors de la gÃƒÂ©nÃƒÂ©ration du rapport livreur :",
        error
      );

      return res.status(500).json({
        success: false,
        message: "Impossible de gÃƒÂ©nÃƒÂ©rer le rapport du livreur.",
      });
    }
  }
);


// ======================================================
// ADMIN DASHBOARD OVERVIEW - F-801
// GET /api/dashboard/overview
// ======================================================
router.get(
  "/overview",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const now = new Date();
      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

      const [
        activeAgencies,
        monthlyParcels,
        firstAttempts,
        deliveredWithDates,
        parcelsWithProofs,
        ratings,
      ] = await Promise.all([
        prisma.agency.count({ where: { isActive: true } }),

        prisma.parcel.count({
          where: { createdAt: { gte: startOfMonth, lte: now } },
        }),

        prisma.deliveryAttempt.findMany({
          where: { attemptNumber: 1 },
          select: { outcome: true },
        }),

        prisma.parcel.findMany({
          where: {
            status: "DELIVERED",
            preferredDeliveryDate: { not: null },
            deliveredAt: { not: null },
          },
          select: {
            preferredDeliveryDate: true,
            deliveredAt: true,
          },
        }),

        prisma.parcel.count({
          where: {
            status: "DELIVERED",
            OR: [
              { deliveryProofNote: { not: null } },
              { photos: { some: {} } },
            ],
          },
        }),

        prisma.parcelRating.aggregate({
          _avg: { rating: true },
          _count: { _all: true },
        }),
      ]);

      const normalizeOutcome = (value: string) =>
        value.normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .trim()
          .toUpperCase();

      const successOutcomes = new Set([
        "SUCCESS", "SUCCEEDED", "DELIVERED",
        "REUSSI", "REUSSIE", "COMPLETED",
      ]);

      const failureOutcomes = new Set([
        "FAILED", "FAILURE", "DELIVERY_FAILED",
        "ECHEC", "UNSUCCESSFUL",
      ]);

      const recognizedAttempts = firstAttempts.filter((attempt) => {
        const outcome = normalizeOutcome(attempt.outcome);
        return successOutcomes.has(outcome) ||
          failureOutcomes.has(outcome);
      });

      const firstAttemptSuccessRate =
        firstAttempts.length > 0 &&
        recognizedAttempts.length === firstAttempts.length
          ? Math.round(
              (firstAttempts.filter((attempt) =>
                successOutcomes.has(normalizeOutcome(attempt.outcome))
              ).length / firstAttempts.length) * 100
            )
          : null;

      const punctualDeliveries = deliveredWithDates.filter((parcel) => {
        const dueDate = new Date(parcel.preferredDeliveryDate!);
        dueDate.setUTCHours(23, 59, 59, 999);
        return parcel.deliveredAt! <= dueDate;
      }).length;

      const punctualityRate = deliveredWithDates.length > 0
        ? Math.round(
            (punctualDeliveries / deliveredWithDates.length) * 100
          )
        : null;

      return res.status(200).json({
        success: true,
        overview: {
          activeAgencies,
          monthlyParcels,
          firstAttemptSuccessRate,
          firstAttemptCount: firstAttempts.length,
          punctualityRate,
          punctualitySampleSize: deliveredWithDates.length,
          recordedDeliveryProofs: parcelsWithProofs,
          averageCustomerRating: ratings._avg.rating === null
            ? null
            : Math.round(ratings._avg.rating * 10) / 10,
          ratingCount: ratings._count._all,
          complaints: null,
        },
      });
    } catch (error) {
      console.error("Erreur lors du chargement du tableau de bord :", error);
      return res.status(500).json({
        success: false,
        message: "Impossible de charger les indicateurs du tableau de bord.",
      });
    }
  }
);

export default router;


