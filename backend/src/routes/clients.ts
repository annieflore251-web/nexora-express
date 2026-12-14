import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";

const router = Router();

router.use(authenticate);

const adminAccess = authorize("ADMIN", "COORDINATOR");

function pagination(value: unknown, fallback: number, max: number) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? Math.min(parsed, max)
    : fallback;
}

// GET /api/clients
// Directory grouped by recipient phone number.
router.get("/", adminAccess, async (req, res) => {
  try {
    const page = pagination(req.query.page, 1, 1000000);
    const limit = pagination(req.query.limit, 20, 100);
    const skip = (page - 1) * limit;
    const search =
      typeof req.query.search === "string" ? req.query.search.trim() : "";

    const where = {
      recipientPhone: { not: "" },
      ...(search
        ? {
            OR: [
              { recipientName: { contains: search, mode: "insensitive" as const } },
              { recipientPhone: { contains: search } },
              { recipientAddress: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const groups = await prisma.parcel.groupBy({
      by: ["recipientPhone"],
      where,
      _count: { _all: true },
      _max: { updatedAt: true },
      orderBy: { _max: { updatedAt: "desc" } },
      skip,
      take: limit,
    });

    const allGroups = await prisma.parcel.groupBy({
      by: ["recipientPhone"],
      where,
    });

    const clients = await Promise.all(
      groups.map(async (group) => {
        const latestParcel = await prisma.parcel.findFirst({
          where: { recipientPhone: group.recipientPhone },
          orderBy: { updatedAt: "desc" },
          select: {
            recipientName: true,
            recipientAddress: true,
            updatedAt: true,
          },
        });

        return {
          phone: group.recipientPhone,
          name: latestParcel?.recipientName ?? "—",
          address: latestParcel?.recipientAddress ?? null,
          parcelCount: group._count._all,
          lastActivity: latestParcel?.updatedAt ?? group._max.updatedAt,
        };
      }),
    );

    return res.json({
      success: true,
      page,
      limit,
      total: allGroups.length,
      totalPages: Math.ceil(allGroups.length / limit),
      clients,
    });
  } catch (error) {
    console.error("Clients directory error:", error);
    return res.status(500).json({
      success: false,
      message: "Impossible de charger la liste des clients.",
    });
  }
});

// GET /api/clients/:phone/parcels
// Parcel history for one recipient.
router.get("/:phone/parcels", adminAccess, async (req, res) => {
  try {
    const phone = String(req.params.phone);
    const page = pagination(req.query.page, 1, 1000000);
    const limit = pagination(req.query.limit, 20, 100);
    const skip = (page - 1) * limit;

    const where = { recipientPhone: phone };

    const [parcels, total] = await prisma.$transaction([
      prisma.parcel.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          trackingNumber: true,
          recipientName: true,
          recipientPhone: true,
          recipientAddress: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          deliveredAt: true,
          deliveryFee: true,
          agency: {
            select: { name: true, city: true },
          },
        },
      }),
      prisma.parcel.count({ where }),
    ]);

    return res.json({
      success: true,
      phone,
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      parcels,
    });
  } catch (error) {
    console.error("Client parcel history error:", error);
    return res.status(500).json({
      success: false,
      message: "Impossible de charger l'historique du client.",
    });
  }
});

export default router;

