interface SmsProResponse {
  success?: boolean;
  message_id?: string;
  status?: string;
}

export async function sendSmsPro(
  phone: string,
  message: string,
): Promise<SmsProResponse> {
  const apiKey = process.env.SMSPRO_API_KEY;
  const senderId = process.env.SMSPRO_SENDER_ID;

  if (!apiKey || !senderId) {
    throw new Error("Configuration SMSPro manquante.");
  }

  const response = await fetch(
    "https://v2.smspro.cm/api/v1/messages",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        to: phone,
        message,
        from: senderId,
      }),
      signal: AbortSignal.timeout(15000),
    },
  );

 if (response.status !== 201) {
  const errorBody = await response.text();

  throw new Error(
    `SMSPro a refusé l'envoi (HTTP ${response.status}) : ${errorBody}`,
  );
}

  return (await response.json()) as SmsProResponse;
}
