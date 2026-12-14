import { Router, type Response } from "express";
import type { AuthenticatedRequest } from "../auth/authenticate.js";
import { prisma } from "../lib/prisma.js";
import { authenticate } from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { DEFAULT_DELIVERY_OTP } from "../lib/message-templates.js";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

router.get("/", async (_req, res) => {
  try {
    const template = await prisma.messageTemplate.upsert({
      where: { code: "DELIVERY_OTP" },
      update: {},
      create: {
        code: "DELIVERY_OTP",
        name: "Code de confirmation de livraison",
        channel: "SMS",
        content: DEFAULT_DELIVERY_OTP,
        isActive: true,
      },
    });

    res.status(200).json({ success: true, template });
  } catch (error) {
    console.error("Erreur de récupération du modèle :", error);
    res.status(500).json({
      success: false,
      message: "Impossible de récupérer le modèle de message.",
    });
  }
});

router.patch("/:id", async (req: AuthenticatedRequest, res: Response) => {
  try {
    const id = req.params.id;
    const { content, isActive } = req.body ?? {};

    if (typeof id !== "string" || !id.trim()) {
      res.status(400).json({
        success: false,
        message: "Identifiant du modèle invalide.",
      });
      return;
    }

    if (
      content !== undefined &&
      (typeof content !== "string" || !content.trim() || content.length > 500)
    ) {
      res.status(400).json({
        success: false,
        message: "Le contenu doit comporter entre 1 et 500 caractères.",
      });
      return;
    }

    if (isActive !== undefined && typeof isActive !== "boolean") {
      res.status(400).json({
        success: false,
        message: "Le statut du modèle est invalide.",
      });
      return;
    }

    if (content === undefined && isActive === undefined) {
      res.status(400).json({
        success: false,
        message: "Aucune modification fournie.",
      });
      return;
    }

    const existing = await prisma.messageTemplate.findUnique({
      where: { id },
    });

    if (!existing) {
      res.status(404).json({
        success: false,
        message: "Modèle de message introuvable.",
      });
      return;
    }

    const updated = await prisma.messageTemplate.update({
      where: { id },
      data: {
        ...(content !== undefined ? { content: content.trim() } : {}),
        ...(isActive !== undefined ? { isActive } : {}),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId: req.user?.userId,
        action: "MESSAGE_TEMPLATE_UPDATED",
        entity: "MessageTemplate",
        entityId: updated.id,
        details: JSON.stringify({
          code: updated.code,
          contentChanged: content !== undefined,
          statusChanged: isActive !== undefined,
          isActive: updated.isActive,
        }),
      },
    });

    res.status(200).json({
      success: true,
      message: "Modèle de message mis à jour.",
      template: updated,
    });
  } catch (error) {
    console.error("Erreur de modification du modèle :", error);
    res.status(500).json({
      success: false,
      message: "Impossible de modifier le modèle de message.",
    });
  }
});

export default router;

