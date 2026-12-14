import { prisma } from "./prisma.js";

const DEFAULT_DELIVERY_OTP =
  "NEXORA EXPRESS : votre code de confirmation de livraison est {{code}}. Il expire dans 5 minutes. Ne le partagez avec personne.";

export async function renderMessageTemplate(
  code: string,
  variables: Record<string, string>,
  fallback: string,
): Promise<string> {
  try {
    const template = await prisma.messageTemplate.findUnique({
      where: { code },
      select: { content: true, isActive: true },
    });

    if (!template || !template.isActive) {
      return fallback;
    }

    return template.content.replace(
      /\{\{(\w+)\}\}/g,
      (placeholder, key: string) =>
        Object.prototype.hasOwnProperty.call(variables, key)
          ? variables[key]
          : placeholder,
    );
  } catch (error) {
    console.error("Erreur de lecture du modèle de message :", error);
    return fallback;
  }
}

export { DEFAULT_DELIVERY_OTP };
