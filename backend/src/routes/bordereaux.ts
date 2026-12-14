import { Prisma } from "../generated/prisma/client.js";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import path from "node:path";
import fs from "node:fs/promises";
import type { Response } from "express";
import { prisma } from "../lib/prisma.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { recordAuditLog } from "../lib/audit.js";
import { extractBordereau } from "../services/gemini.js";

import {
  bordereauUpload,
  validateBordereauImage,
} from "../middleware/bordereau-upload.js";
import {
  parcelPhotoUpload,
  validateUploadedPhoto,
} from "../middleware/upload.js";

const router = Router();

function generateBordereauReference(): string {
  return `BRD-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function generateTrackingNumber(): string {
  return `NEX-${Date.now()}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

router.post(
  "/",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  bordereauUpload.single("image"),
  async (req: AuthenticatedRequest, res) => {
    let uploadedFilePath: string | undefined;

    try {
      if (!req.file) {
        res.status(400).json({
          success: false,
          message: "L'image du bordereau est obligatoire.",
        });
        return;
      }

     uploadedFilePath = req.file.path;
const imagePath = uploadedFilePath;

      const isValidImage = await validateBordereauImage(
        uploadedFilePath
      );

      if (!isValidImage) {
        await fs.unlink(uploadedFilePath);
        uploadedFilePath = undefined;

        res.status(400).json({
          success: false,
          message: "Le contenu du fichier n'est pas une image valide.",
        });
        return;
      }

      const agencyId =
        typeof req.body.agencyId === "string" &&
        req.body.agencyId.trim()
          ? req.body.agencyId.trim()
          : undefined;

      if (agencyId) {
        const agency = await prisma.agency.findUnique({
          where: { id: agencyId },
          select: { id: true },
        });

        if (!agency) {
          await fs.unlink(uploadedFilePath);
          uploadedFilePath = undefined;

          res.status(400).json({
            success: false,
            message: "L'agence indiquÃ©e n'existe pas.",
          });
          return;
        }
      }

      const reference = generateBordereauReference();

      const bordereau = await prisma.bordereau.create({
        data: {
          reference,
          originalImagePath: path.relative(
            process.cwd(),
            uploadedFilePath
          ),
          status: "RECEIVED",
          agencyId: agencyId ?? null,
        },
        select: {
          id: true,
          reference: true,
          status: true,
          agencyId: true,
          receivedAt: true,
        },
      });
      // Le fichier est maintenant associÃ© au bordereau.
// Ne pas le supprimer en cas d'erreur ultÃ©rieure.
uploadedFilePath = undefined;

      await recordAuditLog({
        userId: req.user?.userId,
       action: "BORDEREAU_RECEIVED",
        entity: "Bordereau",
        entityId: bordereau.id,
        details: `RÃ©ception du bordereau ${reference}.`,
      });

      let updatedBordereau;

try {
  const extraction = await extractBordereau(imagePath);

  updatedBordereau = await prisma.bordereau.update({
    where: { id: bordereau.id },
    data: {
      status: "NEEDS_REVIEW",
extractedData: extraction as unknown as Prisma.InputJsonValue,
      confidenceScore: extraction.confidenceScore,
      processingError: null,
    },
    select: {
      id: true,
      reference: true,
      status: true,
      agencyId: true,
      receivedAt: true,
      extractedData: true,
      confidenceScore: true,
      processingError: true,
    },
  });
} catch (error) {
  const processingError =
    error instanceof Error
      ? error.message
      : "Erreur inconnue lors de l'analyse Gemini.";

  console.error("Erreur d'analyse Gemini :", error);

  updatedBordereau = await prisma.bordereau.update({
    where: { id: bordereau.id },
    data: {
      status: "FAILED",
      processingError,
    },
    select: {
      id: true,
      reference: true,
      status: true,
      agencyId: true,
      receivedAt: true,
      extractedData: true,
      confidenceScore: true,
      processingError: true,
    },
  });
}

res.status(201).json({
  success: true,
  message:
    updatedBordereau.status === "NEEDS_REVIEW"
      ? "Bordereau reÃ§u et analysÃ©. VÃ©rification humaine nÃ©cessaire."
      : "Bordereau reÃ§u, mais l'analyse automatique a Ã©chouÃ©.",
  data: updatedBordereau,
});
    } catch (error) {
      if (uploadedFilePath) {
        await fs.unlink(uploadedFilePath).catch(() => undefined);
      }

      console.error("Erreur lors de la rÃ©ception du bordereau :", error);

      res.status(500).json({
        success: false,
        message: "Une erreur est survenue lors de l'enregistrement du bordereau.",
      });
    }
  }
);


// Retry Gemini analysis for an existing failed bordereau
router.post(
  "/:id/retry",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    const bordereauId = String(req.params.id);

    try {
      // Retrieve the existing bordereau
      const bordereau = await prisma.bordereau.findUnique({
        where: { id: bordereauId },
        select: {
          id: true,
          reference: true,
          status: true,
          originalImagePath: true,
        },
      });

      if (!bordereau) {
        res.status(404).json({
          success: false,
          message: "Bordereau introuvable.",
        });
        return;
      }

      if (bordereau.status !== "FAILED") {
        res.status(409).json({
          success: false,
          message: "Seuls les bordereaux en Ã©chec peuvent Ãªtre rÃ©analysÃ©s.",
        });
        return;
      }

      if (!bordereau.originalImagePath) {
        res.status(422).json({
          success: false,
          message: "L'image originale du bordereau est introuvable.",
        });
        return;
      }

      // Atomically claim the bordereau to prevent concurrent retries
      const claimed = await prisma.bordereau.updateMany({
        where: {
          id: bordereauId,
          status: "FAILED",
        },
        data: {
          status: "PROCESSING",
          processingError: null,
          confidenceScore: null,
        },
      });

      if (claimed.count !== 1) {
        res.status(409).json({
          success: false,
          message: "Ce bordereau est dÃ©jÃ  en cours de traitement ou son statut a changÃ©.",
        });
        return;
      }

      try {
        // Reuse the original image; do not upload or create another bordereau
        const imagePath = path.resolve(
          process.cwd(),
          bordereau.originalImagePath
        );

        const extraction = await extractBordereau(imagePath);

        const updatedBordereau = await prisma.bordereau.update({
          where: { id: bordereauId },
          data: {
            status: "NEEDS_REVIEW",
            extractedData: extraction as unknown as Prisma.InputJsonValue,
            confidenceScore: extraction.confidenceScore,
            processingError: null,
          },
          select: {
            id: true,
            reference: true,
            status: true,
            agencyId: true,
            receivedAt: true,
            extractedData: true,
            confidenceScore: true,
            processingError: true,
          },
        });

        await recordAuditLog({
          userId: req.user?.userId,
          action: "BORDEREAU_REANALYZED",
          entity: "Bordereau",
          entityId: bordereauId,
          details: `Nouvelle analyse du bordereau ${bordereau.reference}.`,
        }).catch((auditError) => {
          console.error("Erreur journalisation audit :", auditError);
        });

        res.status(200).json({
          success: true,
          message: "Bordereau rÃ©analysÃ© avec succÃ¨s. VÃ©rification humaine nÃ©cessaire.",
          data: updatedBordereau,
        });
      } catch (error) {
        const processingError =
          error instanceof Error
            ? error.message
            : "Erreur inconnue lors de la nouvelle analyse Gemini.";

        console.error("Erreur de réanalyse Gemini :", error);

        try {
          await prisma.bordereau.update({
            where: { id: bordereauId },
            data: {
              status: "FAILED",
              processingError,
            },
          });

          console.log(`Bordereau ${bordereauId} remis en FAILED.`);
        } catch (recoveryError) {
          console.error("Échec de récupération du statut :", recoveryError);
        }

        res.status(502).json({
          success: false,
          message: "La nouvelle analyse automatique a échoué.",
          error: processingError,
        });
      }
    } catch (error) {
      console.error("Erreur lors de la rÃ©analyse du bordereau :", error);

      res.status(500).json({
        success: false,
        message: "Une erreur est survenue lors de la rÃ©analyse du bordereau.",
      });
    }
  }
);


type BordereauParcelInput = {
  externalTrackingNumber?: string;
  sendingAgency?: string;
  recipientName: string;
  recipientPhone: string;
  recipientAddress?: string;
  deliveryInstructions?: string;
  description?: string;
  conditionOnArrival?: string;
  sealNumber?: string;
  deliveryZone: string;
  isExpress: boolean;
  isBulky: boolean;
  isCashOnDelivery: boolean;
};

// Create multiple parcels from a validated bordereau
router.post(
  "/:id/parcels",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const bordereauId = String(req.params.id);
      const body = req.body as { parcels?: unknown };

      if (!bordereauId.trim()) {
        res.status(400).json({
          success: false,
          message: "Identifiant du bordereau invalide.",
        });
        return;
      }

      if (
        !Array.isArray(body.parcels) ||
        body.parcels.length === 0 ||
        body.parcels.length > 100
      ) {
        res.status(400).json({
          success: false,
          message: "Fournissez entre 1 et 100 colis.",
        });
        return;
      }

      const optionalStringFields = [
        "externalTrackingNumber",
        "sendingAgency",
        "recipientAddress",
        "deliveryInstructions",
        "description",
        "conditionOnArrival",
        "sealNumber",
      ] as const;

      const parcels: BordereauParcelInput[] = [];

      for (let index = 0; index < body.parcels.length; index++) {
        const item: unknown = body.parcels[index];

        if (
          typeof item !== "object" ||
          item === null ||
          Array.isArray(item)
        ) {
          res.status(400).json({
            success: false,
            message: `Les donnÃ©es du colis ${index + 1} sont invalides.`,
          });
          return;
        }

        const input = item as Record<string, unknown>;

        if (
          typeof input.recipientName !== "string" ||
          !input.recipientName.trim() ||
          typeof input.recipientPhone !== "string" ||
          !input.recipientPhone.trim() ||
          typeof input.deliveryZone !== "string" ||
          !input.deliveryZone.trim()
        ) {
          res.status(400).json({
            success: false,
            message:
              `Le nom, le tÃ©lÃ©phone et la zone de livraison sont obligatoires pour le colis ${index + 1}.`,
          });
          return;
        }

        for (const field of optionalStringFields) {
          if (
            input[field] !== undefined &&
            typeof input[field] !== "string"
          ) {
            res.status(400).json({
              success: false,
              message: `Le champ ${field} du colis ${index + 1} doit Ãªtre du texte.`,
            });
            return;
          }
        }

        const booleanFields = [
          "isExpress",
          "isBulky",
          "isCashOnDelivery",
        ] as const;

        for (const field of booleanFields) {
          if (
            input[field] !== undefined &&
            typeof input[field] !== "boolean"
          ) {
            res.status(400).json({
              success: false,
              message: `Le champ ${field} du colis ${index + 1} doit Ãªtre boolÃ©en.`,
            });
            return;
          }
        }

        parcels.push({
          recipientName: input.recipientName.trim(),
          recipientPhone: input.recipientPhone.trim(),
          deliveryZone: input.deliveryZone.trim(),

          externalTrackingNumber:
            typeof input.externalTrackingNumber === "string"
              ? input.externalTrackingNumber.trim() || undefined
              : undefined,

          sendingAgency:
            typeof input.sendingAgency === "string"
              ? input.sendingAgency.trim() || undefined
              : undefined,

          recipientAddress:
            typeof input.recipientAddress === "string"
              ? input.recipientAddress.trim() || undefined
              : undefined,

          deliveryInstructions:
            typeof input.deliveryInstructions === "string"
              ? input.deliveryInstructions.trim() || undefined
              : undefined,

          description:
            typeof input.description === "string"
              ? input.description.trim() || undefined
              : undefined,

          conditionOnArrival:
            typeof input.conditionOnArrival === "string"
              ? input.conditionOnArrival.trim() || undefined
              : undefined,

          sealNumber:
            typeof input.sealNumber === "string"
              ? input.sealNumber.trim() || undefined
              : undefined,

          isExpress: input.isExpress === true,
          isBulky: input.isBulky === true,
          isCashOnDelivery: input.isCashOnDelivery === true,
        });
      }

      const result = await prisma.$transaction(async (tx) => {
        const bordereau = await tx.bordereau.findUnique({
          where: { id: bordereauId },
          select: {
            id: true,
            status: true,
            agencyId: true,
          },
        });

        if (!bordereau) {
          return { error: "NOT_FOUND" as const };
        }

        if (
          bordereau.status !== "RECEIVED" &&
          bordereau.status !== "NEEDS_REVIEW"
        ) {
          return { error: "INVALID_STATUS" as const };
        }

        let agencyName: string | null = null;

        if (bordereau.agencyId) {
          const agency = await tx.agency.findUnique({
            where: { id: bordereau.agencyId },
            select: {
              name: true,
              isActive: true,
            },
          });

          if (!agency || !agency.isActive) {
            return { error: "INVALID_AGENCY" as const };
          }

          agencyName = agency.name;
        }

        const zones = [
          ...new Set(parcels.map((parcel) => parcel.deliveryZone)),
        ];

        const pricingRules = await tx.pricingRule.findMany({
          where: {
            zone: { in: zones },
            isActive: true,
          },
        });

        const pricingByZone = new Map(
          pricingRules.map((rule) => [rule.zone, rule])
        );

        for (const parcel of parcels) {
          if (!pricingByZone.has(parcel.deliveryZone)) {
            return {
              error: "PRICING_NOT_FOUND" as const,
              zone: parcel.deliveryZone,
            };
          }
        }

        // Prevent two simultaneous requests from validating
        // and creating parcels for the same bordereau.
        const claim = await tx.bordereau.updateMany({
          where: {
            id: bordereauId,
            status: {
              in: ["RECEIVED", "NEEDS_REVIEW"],
            },
          },
          data: {
            status: "PROCESSING",
          },
        });

        if (claim.count !== 1) {
          return { error: "CONFLICT" as const };
        }

        const createdParcels = [];

        for (const input of parcels) {
          const pricingRule = pricingByZone.get(
            input.deliveryZone
          )!;

          const deliveryFee =
            pricingRule.baseFee +
            (input.isExpress
              ? pricingRule.expressSurcharge
              : 0) +
            (input.isBulky
              ? pricingRule.bulkySurcharge
              : 0) +
            (input.isCashOnDelivery
              ? pricingRule.cashOnDeliverySurcharge
              : 0);

          const parcel = await tx.parcel.create({
            data: {
              trackingNumber: generateTrackingNumber(),
              recipientConfirmationToken: randomUUID(),

              externalTrackingNumber:
                input.externalTrackingNumber ?? null,

              sendingAgency:
                input.sendingAgency ?? agencyName,

              agencyId: bordereau.agencyId,

              bordereauId: bordereau.id,

              recipientName: input.recipientName,
              recipientPhone: input.recipientPhone,
              recipientAddress:
                input.recipientAddress ?? null,

              deliveryInstructions:
                input.deliveryInstructions ?? null,

              description: input.description ?? null,
              conditionOnArrival:
                input.conditionOnArrival ?? null,

              sealNumber: input.sealNumber ?? null,

              deliveryZone: input.deliveryZone,
              deliveryFee,

              isExpress: input.isExpress,
              isBulky: input.isBulky,
              isCashOnDelivery: input.isCashOnDelivery,

              registeredById: req.user!.userId,

              status: "RECEIVED",

              statusHistory: {
                create: {
                  status: "RECEIVED",
                  note: `Colis enregistrÃ© Ã  partir du bordereau ${bordereauId}.`,
                  changedById: req.user!.userId,
                },
              },
            },
            select: {
              id: true,
              trackingNumber: true,
              recipientName: true,
              recipientPhone: true,
              deliveryZone: true,
              deliveryFee: true,
              status: true,
              bordereauId: true,
            },
          });

          createdParcels.push(parcel);
        }

        await tx.bordereau.update({
          where: { id: bordereauId },
          data: { status: "VALIDATED" },
        });

        await tx.auditLog.create({
          data: {
            userId: req.user!.userId,
            action: "BORDEREAU_VALIDATED",
            entity: "Bordereau",
            entityId: bordereauId,
            details:
              `${createdParcels.length} colis crÃ©Ã©s Ã  partir du bordereau ${bordereauId}.`,
          },
        });

        return {
          parcels: createdParcels,
          count: createdParcels.length,
        };
      });

      if ("error" in result) {
        const errors = {
          NOT_FOUND: [
            404,
            "Bordereau introuvable.",
          ],
          INVALID_STATUS: [
            400,
            "Ce bordereau ne peut pas Ãªtre validÃ© dans son statut actuel.",
          ],
          INVALID_AGENCY: [
            400,
            "L'agence associÃ©e au bordereau est inactive ou introuvable.",
          ],
          PRICING_NOT_FOUND: [
            400,
            `Aucun tarif actif n'est configurÃ© pour la zone ${result.zone}.`,
          ],
          CONFLICT: [
            409,
            "Ce bordereau a Ã©tÃ© modifiÃ© entre-temps. Rechargez ses informations.",
          ],
        } as const;

      const errorDetails = errors[
  result.error as keyof typeof errors
];

const [statusCode, message] = errorDetails;

        res.status(statusCode).json({
          success: false,
          message,
        });
        return;
      }

      res.status(201).json({
        success: true,
        message:
          `${result.count} colis crÃ©Ã©s et bordereau validÃ© avec succÃ¨s.`,
        count: result.count,
        data: result.parcels,
      });
    } catch (error) {
      console.error(
        "Erreur lors de la crÃ©ation des colis depuis le bordereau :",
        error
      );

      res.status(500).json({
        success: false,
        message:
          "Une erreur est survenue lors de la crÃ©ation des colis.",
      });
    }
  }
);

// List bordereaux
router.get(
  "/",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const bordereaux = await prisma.bordereau.findMany({
        orderBy: {
          receivedAt: "desc",
        },
        select: {
          id: true,
          reference: true,
          status: true,
          agencyId: true,
          receivedAt: true,
          createdAt: true,
          agency: {
            select: {
              id: true,
              name: true,
            },
          },
          _count: {
            select: {
              parcels: true,
            },
          },
        },
      });

      res.status(200).json({
        success: true,
        count: bordereaux.length,
        data: bordereaux,
      });
    } catch (error) {
      console.error("Erreur lors de la liste des bordereaux :", error);

      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©cupÃ©rer les bordereaux.",
      });
    }
  }
);

// Get one bordereau
router.get(
  "/:id",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (req, res) => {
    try {
      const bordereau = await prisma.bordereau.findUnique({
       where: {
  id: String(req.params.id),
},
        select: {
          id: true,
          reference: true,
          status: true,
          extractedData: true,
          confidenceScore: true,
          processingError: true,
          originalImagePath: true,
          agencyId: true,
          receivedAt: true,
          createdAt: true,
          updatedAt: true,
          agency: {
            select: {
              id: true,
              name: true,
            },
          },
          parcels: {
            select: {
              id: true,
              trackingNumber: true,
              recipientName: true,
              recipientPhone: true,
              status: true,
            },
          },
        },
      });

      if (!bordereau) {
        res.status(404).json({
          success: false,
          message: "Bordereau introuvable.",
        });
        return;
      }

      const { originalImagePath, ...safeBordereau } = bordereau;

      res.status(200).json({
        success: true,
        data: {
          ...safeBordereau,
          imageAvailable: await fs
            .access(path.resolve(originalImagePath))
            .then(() => true)
            .catch(() => false),
        },
      });
    } catch (error) {
      console.error("Erreur lors de la consultation du bordereau :", error);

      res.status(500).json({
        success: false,
        message: "Impossible de consulter ce bordereau.",
      });
    }
  }
);

// View original bordereau image
router.get(
  "/:id/image",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (req, res) => {
    try {
      const bordereau = await prisma.bordereau.findUnique({
        where: {
  id: String(req.params.id),
},
        select: {
          originalImagePath: true,
        },
      });

      if (!bordereau) {
        res.status(404).json({
          success: false,
          message: "Bordereau introuvable.",
        });
        return;
      }

      const imagePath = path.resolve(bordereau.originalImagePath);

      await fs.access(imagePath);

      res.sendFile(imagePath, (error) => {
        if (error) {
          console.error("Erreur lors de l'envoi de l'image :", error);

          if (!res.headersSent) {
            res.status(500).json({
              success: false,
              message: "Impossible d'afficher l'image.",
            });
          }
        }
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        res.status(404).json({
          success: false,
          message: "Image du bordereau introuvable.",
        });
        return;
      }

      console.error("Erreur lors de la rÃ©cupÃ©ration de l'image :", error);

      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©cupÃ©rer l'image.",
      });
    }
  }
);
// Confirm physical handover of a bordereau
router.post(
  "/:id/handover",
  authenticate,
  authorize("ADMIN", "COORDINATOR", "PARTNER"),
  parcelPhotoUpload.fields([
    { name: "handoverPhoto", maxCount: 1 },
    { name: "signature", maxCount: 1 },
  ]),
  async (req: AuthenticatedRequest, res) => {
    // Handover implementation
    const user = req.user!;
const files = req.files as {
  [fieldname: string]: Express.Multer.File[];
};

const handoverPhoto = files?.handoverPhoto?.[0];
const signature = files?.signature?.[0];

const cleanupFiles = async () => {
  await Promise.all(
    [handoverPhoto, signature]
      .filter((file): file is Express.Multer.File => !!file)
      .map((file) => fs.unlink(file.path).catch(() => undefined))
  );
};

if (!handoverPhoto || !signature) {
  await cleanupFiles();
  res.status(400).json({
    success: false,
    message: "La photo de remise et la signature sont obligatoires.",
  });
  return;
}

const validPhoto = await validateUploadedPhoto(handoverPhoto.path);
const validSignature = await validateUploadedPhoto(signature.path);

if (!validPhoto || !validSignature) {
  await cleanupFiles();
  res.status(400).json({
    success: false,
    message: "Un ou plusieurs fichiers image sont invalides.",
  });
  return;
}
const bordereau = await prisma.bordereau.findFirst({
  where: {
    id: String(req.params.id),
    ...(user.role === "PARTNER"
      ? { agencyId: user.agencyId ?? "__NO_AGENCY__" }
      : {}),
  },
  include: {
  _count: {
    select: { parcels: true },
  },
  parcels: {
    select: {
      id: true,
      conditionOnArrival: true,
    },
  },
},
});

if (!bordereau) {
  await cleanupFiles();
  res.status(404).json({
    success: false,
    message: "Bordereau introuvable ou accÃ¨s non autorisÃ©.",
  });
  return;
}

if (bordereau.status !== "VALIDATED") {
  await cleanupFiles();
  res.status(400).json({
    success: false,
    message: "Seul un bordereau validÃ© peut faire l'objet d'une remise.",
  });
  return;
}
const handedOverBy =
  typeof req.body.handedOverBy === "string"
    ? req.body.handedOverBy.trim()
    : "";

const receivedBy =
  typeof req.body.receivedBy === "string"
    ? req.body.receivedBy.trim()
    : "";

const receivedCount = Number(req.body.receivedCount);

if (
  !handedOverBy ||
  !receivedBy ||
  !Number.isInteger(receivedCount) ||
  receivedCount < 1
) {
  await cleanupFiles();
  res.status(400).json({
    success: false,
    message:
      "Les noms des responsables et le nombre de colis reÃ§us sont obligatoires.",
  });
  return;
}

if (bordereau._count.parcels === 0 ||
    receivedCount !== bordereau._count.parcels) {
  await cleanupFiles();
  res.status(400).json({
    success: false,
    message:
      `Le nombre de colis reÃ§us doit correspondre aux ${bordereau._count.parcels} colis du bordereau.`,
  });
  return;
}
const parcelsWithoutCondition = bordereau.parcels.filter(
  (parcel) => !parcel.conditionOnArrival?.trim()
);

if (parcelsWithoutCondition.length > 0) {
  await cleanupFiles();

  res.status(400).json({
    success: false,
    message: "La condition de chaque colis doit Ãªtre renseignÃ©e avant la remise.",
    data: {
      parcelsWithoutCondition: parcelsWithoutCondition.map(
        (parcel) => parcel.id
      ),
    },
  });
  return;
}
const handoverPhotoUrl =
  `/uploads/parcels/${path.basename(handoverPhoto.filename)}`;

const handoverSignatureUrl =
  `/uploads/parcels/${path.basename(signature.filename)}`;

const result = await prisma.bordereau.updateMany({
  where: {
    id: bordereau.id,
    handedOverAt: null,
  },
  data: {
    handedOverAt: new Date(),
    handedOverBy,
    receivedBy,
    receivedCount,
    handoverPhotoUrl,
    handoverSignatureUrl,
  },
});

if (result.count === 0) {
  await cleanupFiles();
  res.status(409).json({
    success: false,
    message: "La remise de ce bordereau a dÃ©jÃ  Ã©tÃ© enregistrÃ©e.",
  });
  return;
}
await recordAuditLog({
  userId: user.userId,
  action: "BORDEREAU_HANDOVER_CONFIRMED",
  entity: "Bordereau",
  entityId: bordereau.id,
  details: `Remise confirmÃ©e : ${receivedCount} colis. Remis par ${handedOverBy}, rÃ©ceptionnÃ© par ${receivedBy}.`,
});

res.status(200).json({
  success: true,
  message: "Remise du bordereau enregistrÃ©e avec succÃ¨s.",
  data: {
    bordereauId: bordereau.id,
    handedOverAt: new Date(),
    handedOverBy,
    receivedBy,
    receivedCount,
    handoverPhotoUrl,
    handoverSignatureUrl,
  },
});
  }
);
// Retrieve a bordereau handover proof
router.get(
  "/:id/handover-proof/:type",
  authenticate,
  authorize("ADMIN", "COORDINATOR", "PARTNER"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const user = req.user!;
      const type = String(req.params.type);

      if (type !== "photo" && type !== "signature") {
        res.status(400).json({
          success: false,
          message: "Type de preuve invalide.",
        });
        return;
      }

      const bordereau = await prisma.bordereau.findFirst({
        where: {
          id: String(req.params.id),
          ...(user.role === "PARTNER"
            ? { agencyId: user.agencyId ?? "__NO_AGENCY__" }
            : {}),
        },
        select: {
          handoverPhotoUrl: true,
          handoverSignatureUrl: true,
        },
      });

      if (!bordereau) {
        res.status(404).json({
          success: false,
          message: "Bordereau introuvable ou accÃ¨s non autorisÃ©.",
        });
        return;
      }

      const fileUrl =
        type === "photo"
          ? bordereau.handoverPhotoUrl
          : bordereau.handoverSignatureUrl;

      if (!fileUrl) {
        res.status(404).json({
          success: false,
          message: "Preuve de remise introuvable.",
        });
        return;
      }

      const filename = path.basename(fileUrl);
      const filePath = path.resolve("uploads", "parcels", filename);
      const file = await fs.readFile(filePath);

      const extension = path.extname(filename).toLowerCase();
      const mimeTypes: Record<string, string> = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".webp": "image/webp",
      };

      res.setHeader(
        "Content-Type",
        mimeTypes[extension] ?? "application/octet-stream"
      );
      res.setHeader("Cache-Control", "private, no-store");
      res.send(file);
    } catch (error) {
      console.error("Erreur rÃ©cupÃ©ration preuve de remise:", error);
      res.status(500).json({
        success: false,
        message: "Impossible de rÃ©cupÃ©rer la preuve de remise.",
      });
    }
  }
);
export default router;
