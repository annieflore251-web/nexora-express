import { Router } from "express";
import { prisma } from "../lib/prisma.js";
import { hashPassword } from "../auth/password.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "../auth/authenticate.js";
import { authorize } from "../auth/authorize.js";
import { recordAuditLog } from "../lib/audit.js";

const router = Router();

// List active couriers for parcel assignment.
router.get(
  "/couriers",
  authenticate,
  authorize("ADMIN", "COORDINATOR"),
  async (_req, res) => {
    try {
      const couriers = await prisma.user.findMany({
        where: {
          role: "COURIER",
          isActive: true,
        },
        select: {
          id: true,
          fullName: true,
          phone: true,
          role: true,
          isActive: true,
        },
        orderBy: {
          fullName: "asc",
        },
      });

      res.status(200).json({
        success: true,
        count: couriers.length,
        couriers,
      });
    } catch (error) {
      console.error("Failed to retrieve active couriers:", error);
      res.status(500).json({
        success: false,
        message: "Impossible de récupérer les coursiers.",
      });
    }
  },
);

const validRoles = ["ADMIN", "COORDINATOR", "COURIER", "PARTNER"] as const;

router.get("/", authenticate, authorize("ADMIN"), async (_req, res) => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
        agencyId: true,
partnerAgency: {
  select: {
    id: true,
    name: true,
    code: true,
  },
},
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.status(200).json({
      success: true,
      count: users.length,
      users,
    });
  } catch (error) {
    console.error("Ã‰chec de la rÃ©cupÃ©ration du personnel :", error);
    res.status(500).json({
      success: false,
      message: "Une erreur inattendue est survenue.",
    });
  }
});

router.patch(
  "/:id/status",
  authenticate,
  authorize("ADMIN"),
  async (req: AuthenticatedRequest, res) => {
  try {
   const id = req.params.id;

if (typeof id !== "string" || !id.trim()) {
  res.status(400).json({
    success: false,
    message: "Un identifiant d'employÃ© valide est requis.",
  });
  return;
}
    const { isActive } = req.body as { isActive?: boolean };
    

    if (typeof isActive !== "boolean") {
      res.status(400).json({
        success: false,
        message: "isActive doit Ãªtre vrai ou faux.",
      });
      return;
    }
    if (req.user?.userId === id && isActive === false) {
  res.status(400).json({
    success: false,
    message: "Vous ne pouvez pas dÃ©sactiver votre propre compte.",
  });
  return;
}
    

    const existingUser = await prisma.user.findUnique({
  where: { id },
  select: {
    id: true,
    role: true,
    isActive: true,
  },
});

if (!existingUser) {
  res.status(404).json({
    success: false,
    message: "EmployÃ© introuvable.",
  });
  return;
}

if (
  existingUser.role === "ADMIN" &&
  existingUser.isActive &&
  isActive === false
) {
  const activeAdminCount = await prisma.user.count({
    where: {
      role: "ADMIN",
      isActive: true,
    },
  });

  if (activeAdminCount <= 1) {
    res.status(400).json({
      success: false,
      message:
        "Impossible de dÃ©sactiver le dernier administrateur actif.",
    });
    return;
  }
}

  

    const user = await prisma.user.update({
      where: { id },
      data: { isActive },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        isActive: true,
      },
    });
    await recordAuditLog({
  userId: req.user!.userId,
  action: "USER_STATUS_UPDATED",
  entity: "User",
  entityId: id,
  details: `Statut du compte modifiÃ© : ${
    isActive ? "activÃ©" : "dÃ©sactivÃ©"
  }.`,
});

    res.status(200).json({
      success: true,
      message: isActive
        ? "Compte employÃ© activÃ©."
        : "Compte employÃ© dÃ©sactivÃ©.",
      user,
    });
  } catch (error) {
    console.error("Ã‰chec de la modification du statut du compte :", error);
    res.status(500).json({
      success: false,
      message: "Une erreur inattendue est survenue.",
    });
  }
});


router.post("/", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
const { fullName, email, phone, password, role, agencyId } = req.body as {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
  role?: string;
  agencyId?: string;
};
    if (
      typeof fullName !== "string" ||
      !fullName.trim() ||
      typeof password !== "string" ||
      password.length < 12 ||
      typeof role !== "string" ||
      !validRoles.includes(role as (typeof validRoles)[number])
    ) {
      res.status(400).json({
        success: false,
        message: "Le nom, un mot de passe d'au moins 12 caractÃ¨res et un rÃ´le valide sont requis.",
      });
      return;
    }
    const normalizedAgencyId =
  typeof agencyId === "string" && agencyId.trim()
    ? agencyId.trim()
    : null;

if (role === "PARTNER" && !normalizedAgencyId) {
  res.status(400).json({
    success: false,
    message: "Une agence est obligatoire pour un compte partenaire.",
  });
  return;
}

if (normalizedAgencyId) {
  const agency = await prisma.agency.findUnique({
    where: { id: normalizedAgencyId },
    select: { id: true, isActive: true },
  });

  if (!agency || !agency.isActive) {
    res.status(400).json({
      success: false,
      message: "Agence introuvable ou inactive.",
    });
    return;
  }
}

if (role !== "PARTNER" && normalizedAgencyId) {
  res.status(400).json({
    success: false,
    message: "Seuls les comptes partenaires peuvent Ãªtre liÃ©s Ã  une agence.",
  });
  return;
}

    const normalizedEmail =
      typeof email === "string" && email.trim()
        ? email.trim().toLowerCase()
        : null;

    const normalizedPhone =
      typeof phone === "string" && phone.trim()
        ? phone.trim()
        : null;
        if (
  normalizedPhone &&
  !/^\+?[0-9\s()-]{7,20}$/.test(normalizedPhone)
) {
  res.status(400).json({
    success: false,
    message: "Le numÃ©ro de tÃ©lÃ©phone est invalide.",
  });
  return;
}

    if (!normalizedEmail && !normalizedPhone) {
      res.status(400).json({
        success: false,
        message: "Veuillez fournir une adresse e-mail ou un numÃ©ro de tÃ©lÃ©phone.",
      });
      return;
    }

    if (
  normalizedEmail &&
  !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
) {
      res.status(400).json({
        success: false,
        message: "Adresse e-mail invalide.",
      });
      return;
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          ...(normalizedEmail ? [{ email: normalizedEmail }] : []),
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : []),
        ],
      },
    });

    if (existingUser) {
      res.status(409).json({
        success: false,
        message: "Cet e-mail ou ce numÃ©ro de tÃ©lÃ©phone est dÃ©jÃ  enregistrÃ©.",
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
  fullName: fullName.trim(),
  email: normalizedEmail,
  phone: normalizedPhone,
  passwordHash,
  role: role as (typeof validRoles)[number],
  agencyId: normalizedAgencyId,
},
      select: {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  agencyId: true,
  isActive: true,
  createdAt: true,
},
    });
    await recordAuditLog({
  userId: (req as AuthenticatedRequest).user!.userId,
  action: "USER_CREATED",
  entity: "User",
  entityId: user.id,
  details: `Compte employÃ© crÃ©Ã© : ${user.fullName}, rÃ´le ${user.role}.`,
});

    res.status(201).json({
      success: true,
      message: "Compte employÃ© crÃ©Ã© avec succÃ¨s.",
      user,
    });
  } catch (error) {
    console.error("Ã‰chec de la crÃ©ation du compte du personnel :", error);
    res.status(500).json({
      success: false,
      message: "Une erreur inattendue est survenue.",
    });
  }
});


// ADMIN-only: reset a partner account password
router.patch("/:id/password", authenticate, authorize("ADMIN"), async (req, res) => {
  try {
    const { password } = req.body as { password?: string };
    const rawUserId = req.params.id;
    const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;

    if (typeof password !== "string" || password.length < 12) {
      res.status(400).json({
        success: false,
        message: "Le mot de passe doit contenir au moins 12 caractères.",
      });
      return;
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, fullName: true, role: true },
    });

    if (!existingUser) {
      res.status(404).json({
        success: false,
        message: "Utilisateur introuvable.",
      });
      return;
    }

    const passwordHash = await hashPassword(password);

    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });

    await recordAuditLog({
      userId: (req as AuthenticatedRequest).user!.userId,
      action: "USER_PASSWORD_RESET",
      entity: "User",
      entityId: existingUser.id,
      details: `Mot de passe réinitialisé pour ${existingUser.fullName} (${existingUser.role}).`,
    });

    res.json({
      success: true,
      message: "Mot de passe réinitialisé avec succès.",
    });
  } catch (error) {
    console.error("Échec de la réinitialisation du mot de passe partenaire :", error);
    res.status(500).json({
      success: false,
      message: "Une erreur inattendue est survenue.",
    });
  }
});

// ADMIN-only: update user details, role and agency assignment.
router.patch(
  "/:id",
  authenticate,
  authorize("ADMIN"),
  async (req: AuthenticatedRequest, res) => {
    try {
      const rawId = req.params.id;
      const id = Array.isArray(rawId) ? rawId[0] : rawId;

      if (!id) {
        res.status(400).json({ success: false, message: "Identifiant invalide." });
        return;
      }

      const existing = await prisma.user.findUnique({
        where: { id },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          agencyId: true,
          isActive: true,
        },
      });

      if (!existing) {
        res.status(404).json({ success: false, message: "Utilisateur introuvable." });
        return;
      }

      const body = req.body as {
        fullName?: string;
        email?: string | null;
        phone?: string | null;
        role?: string;
        agencyId?: string | null;
      };

      const fullName = body.fullName === undefined
        ? existing.fullName
        : body.fullName.trim();

      const role = body.role === undefined ? existing.role : body.role;

      const email = body.email === undefined
        ? existing.email
        : typeof body.email === "string" && body.email.trim()
          ? body.email.trim().toLowerCase()
          : null;

      const phone = body.phone === undefined
        ? existing.phone
        : typeof body.phone === "string" && body.phone.trim()
          ? body.phone.trim()
          : null;

      const agencyId = body.agencyId === undefined
        ? existing.agencyId
        : typeof body.agencyId === "string" && body.agencyId.trim()
          ? body.agencyId.trim()
          : null;

      if (!fullName || typeof fullName !== "string") {
        res.status(400).json({ success: false, message: "Le nom complet est obligatoire." });
        return;
      }

      if (!validRoles.includes(role as (typeof validRoles)[number])) {
        res.status(400).json({ success: false, message: "Rôle invalide." });
        return;
      }

      if (!email && !phone) {
        res.status(400).json({
          success: false,
          message: "Un e-mail ou un numéro de téléphone est obligatoire.",
        });
        return;
      }

      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ success: false, message: "Adresse e-mail invalide." });
        return;
      }

      if (phone && !/^\+?[0-9\s()-]{7,20}$/.test(phone)) {
        res.status(400).json({ success: false, message: "Numéro de téléphone invalide." });
        return;
      }

      if (role === "PARTNER" && !agencyId) {
        res.status(400).json({
          success: false,
          message: "Une agence est obligatoire pour un compte partenaire.",
        });
        return;
      }

      if (role !== "PARTNER" && agencyId) {
        res.status(400).json({
          success: false,
          message: "Seuls les comptes partenaires peuvent être liés à une agence.",
        });
        return;
      }

      if (agencyId) {
        const agency = await prisma.agency.findUnique({
          where: { id: agencyId },
          select: { id: true, isActive: true },
        });

        if (!agency || !agency.isActive) {
          res.status(400).json({
            success: false,
            message: "Agence introuvable ou inactive.",
          });
          return;
        }
      }

      const duplicate = await prisma.user.findFirst({
        where: {
          id: { not: id },
          OR: [
            ...(email ? [{ email }] : []),
            ...(phone ? [{ phone }] : []),
          ],
        },
        select: { id: true },
      });

      if (duplicate) {
        res.status(409).json({
          success: false,
          message: "Cet e-mail ou ce numéro de téléphone est déjà utilisé.",
        });
        return;
      }

      if (existing.role === "ADMIN" && existing.isActive && role !== "ADMIN") {
        if (req.user?.userId === id) {
          res.status(400).json({
            success: false,
            message: "Vous ne pouvez pas modifier votre propre rôle administrateur.",
          });
          return;
        }

        const activeAdmins = await prisma.user.count({
          where: { role: "ADMIN", isActive: true },
        });

        if (activeAdmins <= 1) {
          res.status(400).json({
            success: false,
            message: "Impossible de retirer le rôle du dernier administrateur actif.",
          });
          return;
        }
      }

      const user = await prisma.user.update({
        where: { id },
        data: {
          fullName,
          email,
          phone,
          role: role as (typeof validRoles)[number],
          agencyId: role === "PARTNER" ? agencyId : null,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          agencyId: true,
          isActive: true,
          createdAt: true,
          partnerAgency: {
            select: { id: true, name: true, code: true },
          },
        },
      });

      await recordAuditLog({
        userId: req.user!.userId,
        action: "USER_DETAILS_UPDATED",
        entity: "User",
        entityId: id,
        details: `Informations du compte modifiées : ${user.fullName}, rôle ${user.role}.`,
      });

      res.status(200).json({
        success: true,
        message: "Compte utilisateur mis à jour.",
        user,
      });
    } catch (error) {
      console.error("Échec de la modification du compte utilisateur :", error);
      res.status(500).json({
        success: false,
        message: "Une erreur inattendue est survenue.",
      });
    }
  },
);

export default router;




