import dns from "node:dns";
import { fileTypeFromFile } from "file-type";
import { GoogleGenAI } from "@google/genai";
import fs from "node:fs/promises";
import path from "node:path";

dns.setDefaultResultOrder("ipv4first");

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("La variable GEMINI_API_KEY est absente du fichier .env.");
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: 30000,
      retryOptions: {
        attempts: 1,
      },
    },
  });
}

export interface ExtractedParcel {
  recipientName: string | null;
  recipientPhone: string | null;
  deliveryZone: string | null;
  destinationAddress: string | null;
  description: string | null;
}

export interface BordereauExtraction {
  parcels: ExtractedParcel[];
  confidenceScore: number;
  warnings: string[];
}

function isRetryableGeminiError(error: unknown): boolean {
  const err = error as {
    name?: unknown;
    status?: unknown;
    code?: unknown;
    message?: unknown;
  };

  const status = Number(err?.status);
  const details = `${err?.name ?? ""} ${err?.code ?? ""} ${err?.message ?? error}`;

  return (
    [408, 429, 500, 502, 503, 504].includes(status) ||
    /503|429|UNAVAILABLE|RESOURCE_EXHAUSTED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|AbortError|fetch failed/i.test(details)
  );
}

async function withGeminiRetry<T>(
  operation: () => Promise<T>,
): Promise<T> {
  const delays = [2000, 5000, 10000];

  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt === 3 || !isRetryableGeminiError(error)) {
        throw error;
      }

      const delay = delays[attempt] + Math.floor(Math.random() * 1000);

      console.warn(
        `Gemini indisponible. Nouvelle tentative ${attempt + 1}/3 dans ${delay} ms.`,
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw new Error("Échec des tentatives Gemini.");
}
export async function extractBordereau(
  imagePath: string,
): Promise<BordereauExtraction> {
  const absolutePath = path.resolve(imagePath);
  const imageBuffer = await fs.readFile(absolutePath);

  const detectedFileType = await fileTypeFromFile(absolutePath);
const mimeType = detectedFileType?.mime;

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

if (!mimeType || !allowedMimeTypes.includes(mimeType)) {
  throw new Error("Format d'image du bordereau non pris en charge.");
}

  const response = await withGeminiRetry(() => getGeminiClient().models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: [
      {
        inlineData: {
          mimeType,
          data: imageBuffer.toString("base64"),
        },
      },
      {
        text: `
Tu es un assistant spÃ©cialisÃ© dans la lecture de bordereaux de transport au Cameroun.

Analyse attentivement cette image et extrais les informations de chaque colis.

Pour chaque colis, retourne :
- recipientName : nom du destinataire
- recipientPhone : numÃ©ro de tÃ©lÃ©phone
- deliveryZone : zone de livraison, uniquement si elle est clairement indiquÃ©e
- destinationAddress : adresse de destination
- description : description du colis si elle est prÃ©sente

RÃ¨gles importantes :
1. N'invente aucune information.
2. Si une information est absente ou illisible, retourne null.
3. Ne transforme pas une information incertaine en information certaine.
4. Si plusieurs colis sont prÃ©sents, retourne-les tous.
5. Ajoute un avertissement pour toute information ambiguÃ« ou difficile Ã  lire.
6. confidenceScore doit Ãªtre un nombre entre 0 et 1.

Retourne uniquement un JSON respectant cette structure :
{
  "parcels": [
    {
      "recipientName": null,
      "recipientPhone": null,
      "deliveryZone": null,
      "destinationAddress": null,
      "description": null
    }
  ],
  "confidenceScore": 0,
  "warnings": []
}
        `,
      },
    ],
    config: {
      responseMimeType: "application/json",
    },
  }));

  const result = response.text;

  if (!result) {
    throw new Error("Gemini n'a retournÃ© aucune donnÃ©e.");
  }

  const extracted = JSON.parse(result) as BordereauExtraction;

  return extracted;
}




