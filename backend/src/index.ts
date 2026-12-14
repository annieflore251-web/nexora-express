import swaggerUi from "swagger-ui-express";
import swaggerDocument from "./swagger.js";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { prisma } from "./lib/prisma.js";
import authRoutes from "./routes/auth.js";
import {
  authenticate,
  type AuthenticatedRequest,
} from "./auth/authenticate.js";
import { authorize } from "./auth/authorize.js";
import userRoutes from "./routes/users.js";
import parcelRoutes from "./routes/parcels.js";
dotenv.config();
import dashboardRoutes from "./routes/dashboard.js";
import auditRoutes from "./routes/audit.js";
import messageTemplateRoutes from "./routes/message-templates.js";
import agencyRoutes from "./routes/agencies.js";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import pricingRoutes from "./routes/pricing.js";
import parcelImportRoutes from "./routes/parcel-import.js";
import recipientConfirmationRoutes from "./routes/recipient-confirmation.js";
import bordereauRoutes from "./routes/bordereaux.js";
import ratingsRoutes from "./routes/ratings.js";
import dns from "node:dns";
import clientRoutes from "./routes/clients.js";
import courierLocationRoutes from "./routes/courier-locations.js";
import tourRoutes from "./routes/tours.js";
import codRoutes from "./routes/cod.js";

dns.setDefaultResultOrder("ipv4first");
1
const app = express();
const PORT = Number(process.env.PORT) || 4000;
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS ?? "http://localhost:5173,http://localhost:3000,http://localhost:8081")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.disable("x-powered-by");
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https:"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        objectSrc: ["'none'"],
      },
    },
    crossOriginResourcePolicy: false,
  })
);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Trop de tentatives de connexion. RÃ©essayez dans 15 minutes.",
  },
});

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("Origin non autorisÃ©e par la politique CORS."));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Permissions-Policy", "geolocation=(self), microphone=()");
  next();
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

app.use("/api/auth/login", loginLimiter);
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/parcels/import", parcelImportRoutes);
app.use("/api/parcels", parcelRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/audit", auditRoutes);
app.use("/api/message-templates", messageTemplateRoutes);
app.use("/api/agencies", agencyRoutes);
app.use("/api/pricing", pricingRoutes);
app.use("/api/recipient-confirmation", recipientConfirmationRoutes);
app.use("/api/bordereaux", bordereauRoutes);
app.use("/api/ratings", ratingsRoutes);
app.use("/api/courier-locations", courierLocationRoutes);
app.use("/api/tours", tourRoutes);
app.use("/api/clients", clientRoutes);
app.use("/api/cod", codRoutes);


app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "L'API NEXORA EXPRESS fonctionne correctement.",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/db-check", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      success: true,
      message: "Connexion Ã  PostgreSQL rÃ©ussie.",
    });
  } catch (error) {
    console.error("Ã‰chec de la connexion Ã  la base de donnÃ©es :", error);

    res.status(500).json({
      success: false,
      message: "Ã‰chec de la connexion Ã  la base de donnÃ©es.",
    });
  }
});

app.get("/api/auth/me", authenticate, (req, res) => {
  const authReq = req as AuthenticatedRequest;

  res.status(200).json({
    success: true,
    user: authReq.user,
  });
});

app.get(
  "/api/admin/test",
  authenticate,
  authorize("ADMIN"),
  (_req, res) => {
    res.status(200).json({
      success: true,
      message: "AccÃ¨s administrateur autorisÃ©.",
    });
  }
);
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route introuvable.",
  });
});

app.use(
  (
    error: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (error.message === "Origin non autorisÃ©e par la politique CORS.") {
      res.status(403).json({
        success: false,
        message: "Origine non autorisÃ©e.",
      });
      return;
    }

    console.error("Erreur inattendue de l'API :", error);

    if (res.headersSent) {
      return;
    }

    res.status(500).json({
      success: false,
      message: "Une erreur inattendue s'est produite.",
    });
  }
);

app.listen(PORT, () => {
  console.log(`API NEXORA EXPRESS dÃ©marrÃ©e sur http://localhost:${PORT}`);
});





