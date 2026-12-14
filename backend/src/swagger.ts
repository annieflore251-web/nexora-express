
const swaggerDocument = {
  openapi: "3.0.0",
  info: {
    title: "NEXORA EXPRESS API",
    version: "1.0.0",
    description: "API de gestion des colis de NEXORA EXPRESS.",
  },
  servers: [
    {
      url: "http://localhost:4000",
      description: "Serveur local",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/api/health": {
      get: {
        summary: "VÃ©rifier le fonctionnement de l'API",
        security: [],
        responses: {
          "200": { description: "L'API fonctionne." },
        },
      },
    },

    "/api/db-check": {
      get: {
        summary: "VÃ©rifier la connexion Ã  la base de donnÃ©es",
        security: [],
        responses: {
          "200": { description: "Connexion rÃ©ussie." },
        },
      },
    },

    "/api/auth/login": {
      post: {
        summary: "Se connecter",
        description:
          "Authentification par adresse e-mail ou numÃ©ro de tÃ©lÃ©phone et mot de passe.",
        security: [],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["identifier", "password"],
                properties: {
                  identifier: {
                    type: "string",
                    example: "admin@example.com",
                  },
                  password: {
                    type: "string",
                    format: "password",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Connexion rÃ©ussie. Jeton JWT retournÃ©." },
          "400": { description: "Informations de connexion manquantes." },
          "401": { description: "Identifiants incorrects." },
        },
      },
    },
        "/api/dashboard/stats": {
      get: {
        summary: "Obtenir les statistiques du tableau de bord",
        description:
          "RÃ©servÃ© aux administrateurs et coordinateurs.",
        responses: {
          "200": {
            description: "Statistiques rÃ©cupÃ©rÃ©es avec succÃ¨s.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: { type: "boolean", example: true },
                    totalParcels: { type: "integer", example: 2 },
                    parcelsByStatus: {
                      type: "object",
                      additionalProperties: { type: "integer" },
                      example: {
                        RECEIVED: 2,
                        REGISTERED: 0,
                        AWAITING_DELIVERY: 0,
                        OUT_FOR_DELIVERY: 0,
                        DELIVERED: 0,
                        DELIVERY_FAILED: 0,
                        RETURNED: 0,
                      },
                    },
                  },
                },
              },
            },
          },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

    "/api/parcels": {
      get: {
        summary: "Lister les colis",
        description:
          "RÃ©servÃ© aux administrateurs, coordinateurs et livreurs. Les livreurs voient uniquement leurs colis assignÃ©s.",
        responses: {
          "200": {
            description: "Liste des colis rÃ©cupÃ©rÃ©e avec succÃ¨s.",
          },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
        },
      },

      post: {
        summary: "Enregistrer un nouveau colis",
        description: "RÃ©servÃ© aux administrateurs et coordinateurs.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["recipientName", "recipientPhone"],
                properties: {
                  externalTrackingNumber: { type: "string" },
                  sendingAgency: { type: "string" },
                  recipientName: {
                    type: "string",
                    example: "Jean Dupont",
                  },
                  recipientPhone: {
                    type: "string",
                    example: "+237600000000",
                  },
                  recipientAddress: { type: "string" },
                  deliveryInstructions: { type: "string" },
                  description: { type: "string" },
                  conditionOnArrival: { type: "string" },
                  sealNumber: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Colis enregistrÃ© avec succÃ¨s." },
          "400": { description: "DonnÃ©es invalides." },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
        },
      },
    },

    "/api/parcels/{id}": {
      get: {
        summary: "Consulter les dÃ©tails d'un colis",
        description:
          "RÃ©cupÃ¨re les dÃ©tails d'un colis, son historique de statuts et ses photos. Les livreurs peuvent consulter uniquement leurs colis assignÃ©s.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Identifiant interne UUID du colis.",
            schema: {
              type: "string",
              format: "uuid",
            },
          },
        ],
        responses: {
          "200": {
            description: "DÃ©tails du colis rÃ©cupÃ©rÃ©s avec succÃ¨s.",
          },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
          "404": { description: "Colis introuvable." },
        },
      },
    },
    
    "/api/parcels/{id}/delivery-otp": {
      post: {
        summary: "Envoyer le code OTP de livraison par SMS",
        description:
          "RÃ©servÃ© au livreur affectÃ© au colis. Envoie un code de confirmation valable 5 minutes au destinataire.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Identifiant UUID du colis.",
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Code OTP envoyÃ© ou acceptÃ© par le fournisseur SMS." },
          "400": { description: "Colis non Ã©ligible ou numÃ©ro invalide." },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ© ou colis non assignÃ© au livreur." },
          "404": { description: "Colis introuvable." },
          "500": { description: "Erreur lors de l'envoi du SMS." },
        },
      },
    },

    "/api/parcels/{id}/verify-delivery-otp": {
      post: {
        summary: "VÃ©rifier le code OTP de livraison",
        description:
          "RÃ©servÃ© au livreur affectÃ© au colis. Le code doit comporter 6 chiffres et ne peut Ãªtre validÃ© aprÃ¨s expiration.",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            description: "Identifiant UUID du colis.",
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["code"],
                properties: {
                  code: {
                    type: "string",
                    pattern: "^\\d{6}$",
                    example: "123456",
                  },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Code OTP vÃ©rifiÃ© avec succÃ¨s." },
          "400": { description: "Code invalide, expirÃ© ou nombre maximal de tentatives atteint." },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ© ou colis non assignÃ© au livreur." },
          "404": { description: "Colis ou code OTP introuvable." },
        },
      },
    },

    
    "/api/parcels/tracking/{trackingNumber}": {
      get: {
        summary: "Suivre un colis publiquement",
        description:
          "Permet de consulter le statut et l'historique d'un colis sans authentification. Aucune information personnelle du destinataire n'est exposÃ©e.",
        security: [],
        parameters: [
          {
            name: "trackingNumber",
            in: "path",
            required: true,
            description: "NumÃ©ro de suivi du colis.",
            schema: {
              type: "string",
            },
            example: "NX-ABC12345",
          },
        ],
        responses: {
          "200": {
            description: "Informations de suivi rÃ©cupÃ©rÃ©es avec succÃ¨s.",
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    success: {
                      type: "boolean",
                      example: true,
                    },
                    tracking: {
                      type: "object",
                      properties: {
                        trackingNumber: { type: "string" },
                        status: { type: "string" },
                        createdAt: {
                          type: "string",
                          format: "date-time",
                        },
                        receivedAt: {
                          type: "string",
                          format: "date-time",
                          nullable: true,
                        },
                        deliveredAt: {
                          type: "string",
                          format: "date-time",
                          nullable: true,
                        },
                        statusHistory: {
                          type: "array",
                          items: {
                            type: "object",
                            properties: {
                              status: { type: "string" },
                              changedAt: {
                                type: "string",
                                format: "date-time",
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          "400": { description: "NumÃ©ro de suivi manquant ou invalide." },
          "404": { description: "Colis introuvable." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

    
    "/api/agencies": {
      get: {
        summary: "Lister les agences",
        description: "RÃ©servÃ© aux administrateurs et coordinateurs.",
        parameters: [
          {
            name: "search",
            in: "query",
            schema: { type: "string" },
            description: "Rechercher par nom, code ou ville.",
          },
          {
            name: "active",
            in: "query",
            schema: { type: "boolean" },
            description: "Filtrer par statut actif ou inactif.",
          },
        ],
        responses: {
          "200": { description: "Liste des agences." },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
        },
      },
      post: {
        summary: "CrÃ©er une agence",
        description: "RÃ©servÃ© aux administrateurs et coordinateurs.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["name", "code"],
                properties: {
                  name: { type: "string", example: "Agence Centrale" },
                  code: { type: "string", example: "AG-YDE-001" },
                  city: { type: "string", example: "YaoundÃ©" },
                  address: { type: "string" },
                  phone: { type: "string" },
                  email: { type: "string", format: "email" },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Agence crÃ©Ã©e." },
          "400": { description: "DonnÃ©es invalides." },
          "409": { description: "Code dÃ©jÃ  utilisÃ©." },
        },
      },
    },

    "/api/agencies/{id}": {
      get: {
        summary: "Consulter une agence et ses colis rÃ©cents",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        responses: {
          "200": { description: "Agence trouvÃ©e." },
          "404": { description: "Agence introuvable." },
        },
      },
      patch: {
        summary: "Modifier ou dÃ©sactiver une agence",
        parameters: [
          {
            name: "id",
            in: "path",
            required: true,
            schema: { type: "string", format: "uuid" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  code: { type: "string" },
                  city: { type: "string", nullable: true },
                  address: { type: "string", nullable: true },
                  phone: { type: "string", nullable: true },
                  email: { type: "string", nullable: true },
                  isActive: { type: "boolean" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Agence mise Ã  jour." },
          "404": { description: "Agence introuvable." },
        },
      },
    },

  
"/api/bordereaux/{id}": {
  get: {
    summary: "Consulter un bordereau",
    description:
      "RÃ©cupÃ¨re les dÃ©tails d'un bordereau, les donnÃ©es extraites par Gemini et les colis associÃ©s.",
    parameters: [
      {
        in: "path",
        name: "id",
        required: true,
        schema: { type: "string" },
        description: "Identifiant du bordereau.",
      },
    ],
    responses: {
      "200": {
        description: "Bordereau rÃ©cupÃ©rÃ© avec succÃ¨s.",
      },
      "400": { description: "Identifiant invalide." },
      "401": { description: "Authentification requise." },
      "403": { description: "AccÃ¨s refusÃ©." },
      "404": { description: "Bordereau introuvable." },
      "500": { description: "Erreur interne du serveur." },
    },
  },
},

"/api/bordereaux/{id}/retry": {
  post: {
    summary: "Relancer l'analyse Gemini d'un bordereau",
    description:
      "Relance l'analyse automatique d'un bordereau en échec en utilisant son image originale déjà enregistrée. Aucun nouveau bordereau ni colis n'est créé. Réservé aux administrateurs et coordinateurs.",
    parameters: [
      {
        name: "id",
        in: "path",
        required: true,
        description: "Identifiant UUID du bordereau.",
        schema: { type: "string", format: "uuid" },
      },
    ],
    responses: {
      "200": {
        description: "Bordereau réanalysé avec succès. Vérification humaine nécessaire.",
      },
      "404": { description: "Bordereau introuvable." },
      "409": {
        description: "Bordereau non éligible à la réanalyse ou déjà en cours de traitement.",
      },
      "422": { description: "Image originale introuvable." },
      "502": { description: "La nouvelle analyse Gemini a échoué." },
      "401": { description: "Authentification requise." },
      "403": { description: "Accès refusé." },
      "500": { description: "Erreur interne du serveur." },
    },
  },
},
"/api/bordereaux/{id}/image": {
  get: {
    summary: "Consulter l'image d'un bordereau",
    description:
      "RÃ©cupÃ¨re l'image originale du bordereau envoyÃ©.",
    parameters: [
      {
        in: "path",
        name: "id",
        required: true,
        schema: { type: "string" },
        description: "Identifiant du bordereau.",
      },
    ],
    responses: {
      "200": {
        description: "Image du bordereau rÃ©cupÃ©rÃ©e avec succÃ¨s.",
        content: {
          "image/jpeg": {
            schema: { type: "string", format: "binary" },
          },
          "image/png": {
            schema: { type: "string", format: "binary" },
          },
          "image/webp": {
            schema: { type: "string", format: "binary" },
          },
        },
      },
      "401": { description: "Authentification requise." },
      "403": { description: "AccÃ¨s refusÃ©." },
      "404": { description: "Bordereau ou image introuvable." },
      "500": { description: "Erreur interne du serveur." },
    },
  },
},

"/api/bordereaux/{id}/parcels": {
  post: {
    summary: "Valider un bordereau et crÃ©er les colis",
    description:
      "Permet Ã  un administrateur ou coordinateur de vÃ©rifier les informations extraites par Gemini, de les corriger et de crÃ©er les colis associÃ©s au bordereau. Les frais de livraison sont calculÃ©s automatiquement.",
    parameters: [
      {
        in: "path",
        name: "id",
        required: true,
        schema: { type: "string" },
        description: "Identifiant du bordereau.",
      },
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            type: "object",
            required: ["parcels"],
            properties: {
              parcels: {
                type: "array",
                minItems: 1,
                maxItems: 100,
                items: {
                  type: "object",
                  required: [
                    "recipientName",
                    "recipientPhone",
                    "deliveryZone",
                  ],
                  properties: {
                    externalTrackingNumber: { type: "string" },
                    sendingAgency: { type: "string" },
                    recipientName: { type: "string" },
                    recipientPhone: { type: "string" },
                    recipientAddress: { type: "string" },
                    deliveryInstructions: { type: "string" },
                    description: { type: "string" },
                    conditionOnArrival: { type: "string" },
                    sealNumber: { type: "string" },
                    deliveryZone: { type: "string" },
                    isExpress: { type: "boolean" },
                    isBulky: { type: "boolean" },
                    isCashOnDelivery: { type: "boolean" },
                  },
                },
              },
            },
          },
        },
      },
    },
    responses: {
      "201": {
        description: "Colis crÃ©Ã©s et bordereau validÃ© avec succÃ¨s.",
      },
      "400": {
        description: "DonnÃ©es invalides ou bordereau non validable.",
      },
      "401": { description: "Authentification requise." },
      "403": { description: "AccÃ¨s refusÃ©." },
      "404": { description: "Bordereau introuvable." },
      "500": { description: "Erreur interne du serveur." },
    },
  },
},
  
    "/api/bordereaux": {
      get: {
  summary: "Lister les bordereaux",
  description:
    "RÃ©servÃ© aux administrateurs et coordinateurs.",
  responses: {
    "200": {
      description: "Liste des bordereaux rÃ©cupÃ©rÃ©e avec succÃ¨s.",
    },
    "401": { description: "Authentification requise." },
    "403": { description: "AccÃ¨s refusÃ©." },
    "500": { description: "Erreur interne du serveur." },
  },
},
  post: {
    summary: "Recevoir et analyser un bordereau",
    description:
      "RÃ©servÃ© aux administrateurs et coordinateurs. Envoie une image du bordereau pour extraction automatique des informations par Gemini. Une vÃ©rification humaine est nÃ©cessaire avant la crÃ©ation des colis.",
    requestBody: {
      required: true,
      content: {
        "multipart/form-data": {
          schema: {
            type: "object",
            required: ["image"],
            properties: {
              image: {
                type: "string",
                format: "binary",
                description: "Image JPG, PNG ou WEBP (maximum 5 Mo).",
              },
              agencyId: {
                type: "string",
                format: "uuid",
                description: "Identifiant facultatif de l'agence.",
              },
            },
          },
        },
      },
    },
    responses: {
      "201": {
        description:
          "Bordereau reÃ§u. Analyse effectuÃ©e ou Ã©chec de l'analyse.",
      },
      "400": { description: "Image ou agence invalide." },
      "401": { description: "Authentification requise." },
      "403": { description: "AccÃ¨s refusÃ©." },
      "500": { description: "Erreur interne du serveur." },
    },
  },
},


    "/api/courier-locations": {
      post: {
        summary: "Enregistrer la position GPS du coursier",
        description:
          "Permet au coursier connecté d'enregistrer ses coordonnées GPS. Le courierId est déterminé automatiquement à partir du compte authentifié.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["latitude", "longitude"],
                properties: {
                  latitude: {
                    type: "number",
                    minimum: -90,
                    maximum: 90,
                    example: 3.848,
                  },
                  longitude: {
                    type: "number",
                    minimum: -180,
                    maximum: 180,
                    example: 11.502,
                  },
                  accuracy: {
                    type: "number",
                    minimum: 0,
                    nullable: true,
                    example: 10,
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Position GPS enregistrée." },
          "400": { description: "Coordonnées GPS invalides." },
          "401": { description: "Authentification requise." },
          "403": { description: "Accès réservé aux coursiers." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

    "/api/courier-locations/me": {
      get: {
        summary: "Consulter sa dernière position GPS",
        description: "Permet au coursier connecté de consulter sa dernière position enregistrée.",
        responses: {
          "200": { description: "Dernière position récupérée." },
          "401": { description: "Authentification requise." },
          "403": { description: "Accès réservé aux coursiers." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

    "/api/courier-locations/latest": {
      get: {
        summary: "Consulter les dernières positions des coursiers",
        description:
          "Réservé aux administrateurs et coordinateurs. Retourne la dernière position connue de chaque coursier actif.",
        responses: {
          "200": { description: "Positions des coursiers récupérées." },
          "401": { description: "Authentification requise." },
          "403": { description: "Accès réservé aux administrateurs et coordinateurs." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

     "/api/ratings/{token}": {
      post: {
        summary: "Ã‰valuer un colis livrÃ©",
        description:
          "Permet au destinataire de noter sa livraison de 1 Ã  5 et de laisser un commentaire facultatif grÃ¢ce Ã  son token personnel.",
        security: [],
        parameters: [
          {
            name: "token",
            in: "path",
            required: true,
            schema: { type: "string" },
          },
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["rating"],
                properties: {
                  rating: {
                    type: "integer",
                    minimum: 1,
                    maximum: 5,
                    example: 5,
                  },
                  comment: {
                    type: "string",
                    maxLength: 1000,
                    example: "Livraison rapide et service satisfaisant.",
                  },
                },
              },
            },
          },
        },
        responses: {
          "201": { description: "Ã‰valuation enregistrÃ©e." },
          "400": { description: "Note ou commentaire invalide." },
          "404": { description: "Token invalide ou colis non livrÃ©." },
          "409": { description: "Colis dÃ©jÃ  Ã©valuÃ©." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },

    "/api/ratings": {
      get: {
        summary: "Consulter les Ã©valuations",
        description:
          "RÃ©servÃ© aux administrateurs et coordinateurs.",
        responses: {
          "200": { description: "Ã‰valuations rÃ©cupÃ©rÃ©es avec succÃ¨s." },
          "401": { description: "Authentification requise." },
          "403": { description: "AccÃ¨s refusÃ©." },
          "500": { description: "Erreur interne du serveur." },
        },
      },
    },
  },
};

export default swaggerDocument;

