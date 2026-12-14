
import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";

const router = Router();

// Enregistrer la position du coursier connecté
router.post(
  "/",
  authenticate,
  authorize("COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { latitude, longitude, accuracy } = req.body;

      if (
        typeof latitude !== "number" ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90
      ) {
        return res.status(400).json({ message: "Latitude invalide." });
      }

      if (
        typeof longitude !== "number" ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180
      ) {
        return res.status(400).json({ message: "Longitude invalide." });
      }

      if (
        accuracy !== undefined &&
        accuracy !== null &&
        (typeof accuracy !== "number" ||
          !Number.isFinite(accuracy) ||
          accuracy < 0)
      ) {
        return res.status(400).json({ message: "Précision GPS invalide." });
      }

      const location = await prisma.courierLocation.create({
        data: {
          courierId: req.user!.userId,
          latitude,
          longitude,
          accuracy: accuracy ?? null,
        },
      });

      return res.status(201).json({
        message: "Position enregistrée.",
        location,
      });
    } catch (error) {
      console.error("Erreur enregistrement position GPS :", error);
      return res.status(500).json({
        message: "Impossible d'enregistrer la position GPS.",
      });
    }
  }
);

// Dernière position du coursier connecté
router.get(
  "/me",
  authenticate,
  authorize("COURIER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const location = await prisma.courierLocation.findFirst({
        where: { courierId: req.user!.userId },
        orderBy: { recordedAt: "desc" },
      });

      return res.json({ location });
    } catch (error) {
      console.error("Erreur récupération position GPS :", error);
      return res.status(500).json({
        message: "Impossible de récupérer la position GPS.",
      });
    }
  }
);

// Dernières positions de tous les coursiers actifs
router.get(
  "/latest",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const locations = await prisma.courierLocation.findMany({
        where: {
          courier: {
            is: {
              role: "COURIER",
              isActive: true,
            },
          },
        },
        orderBy: { recordedAt: "desc" },
        distinct: ["courierId"],
        include: {
          courier: {
            select: {
              id: true,
              fullName: true,
              phone: true,
            },
          },
        },
      });

      return res.json({ locations });
    } catch (error) {
      console.error("Erreur récupération positions coursiers :", error);
      return res.status(500).json({
        message: "Impossible de récupérer les positions des coursiers.",
      });
    }
  }
);

export default router;
