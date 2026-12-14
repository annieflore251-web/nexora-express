import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";

const router = Router();
// Consulter un lien d'évaluation
router.get("/:token", async (req, res) => {
  try {
    const token = String(req.params.token ?? "");

    const parcel = await prisma.parcel.findUnique({
      where: { ratingToken: token },
      include: { rating: true },
    });

    if (!parcel || parcel.status !== "DELIVERED") {
      return res.status(404).json({
        success: false,
        message: "Lien d'évaluation invalide ou colis non livré.",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        trackingNumber: parcel.trackingNumber,
        alreadyRated: Boolean(parcel.rating),
      },
    });
  } catch (error) {
    console.error("Erreur lors de la consultation du lien :", error);

    return res.status(500).json({
      success: false,
      message: "Impossible de récupérer les informations du lien.",
    });
  }
});

// Évaluer un colis livré à l'aide du token
router.post("/:token", async (req, res) => {
  try {
    const token = String(req.params.token ?? "");
    const { rating, comment } = req.body;

    // Validation de la note
    if (
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return res.status(400).json({
        success: false,
        message: "La note doit être un nombre entier entre 1 et 5.",
      });
    }

    // Validation du commentaire
    if (
      comment !== undefined &&
      comment !== null &&
      (typeof comment !== "string" || comment.length > 1000)
    ) {
      return res.status(400).json({
        success: false,
        message: "Le commentaire ne doit pas dépasser 1000 caractères.",
      });
    }

    // Vérifier le token et le statut du colis
    const parcel = await prisma.parcel.findUnique({
      where: { ratingToken: token },
      include: { rating: true },
    });

    if (!parcel || parcel.status !== "DELIVERED") {
      return res.status(404).json({
        success: false,
        message: "Lien d'évaluation invalide ou colis non livré.",
      });
    }

    // Empêcher une deuxième évaluation
    if (parcel.rating) {
      return res.status(409).json({
        success: false,
        message: "Ce colis a déjà été évalué.",
      });
    }

    const evaluation = await prisma.parcelRating.create({
      data: {
        parcelId: parcel.id,
        rating,
        comment: comment?.trim() || null,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Merci pour votre évaluation !",
      data: {
        rating: evaluation.rating,
        comment: evaluation.comment,
        createdAt: evaluation.createdAt,
      },
    });
  } catch (error) {
    console.error("Erreur lors de l'évaluation :", error);

    return res.status(500).json({
      success: false,
      message: "Une erreur est survenue lors de l'évaluation.",
    });
  }
});
// Consulter les évaluations des destinataires
router.get(
  "/",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const evaluations = await prisma.parcelRating.findMany({
        orderBy: {
          createdAt: "desc",
        },
        include: {
          parcel: {
            select: {
              trackingNumber: true,
              recipientName: true,
              deliveryZone: true,
            },
          },
        },
      });

      return res.status(200).json({
        success: true,
        total: evaluations.length,
        data: evaluations,
      });
      } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return res.status(409).json({
        success: false,
        message: "Ce colis a déjà été évalué.",
      });
    }

    console.error("Erreur lors de l'évaluation :", error);

    return res.status(500).json({
      success: false,
      message: "Une erreur est survenue lors de l'évaluation.",
    });
  }

      return res.status(500).json({
        success: false,
        message: "Impossible de récupérer les évaluations.",
      });
    }
  
);

export default router;