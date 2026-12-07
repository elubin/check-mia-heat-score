const DEFAULT_URL = "https://www.bocatennisladder.com/api/sms/ping";

function pingUrl() {
  return String(process.env.SMS_PING_URL || DEFAULT_URL).trim() || DEFAULT_URL;
}

function maxAttempts() {
  const n = Number(process.env.SMS_PING_MAX_ATTEMPTS || "3");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 3;
}

function retryDelayMs() {
  const n = Number(process.env.SMS_PING_RETRY_DELAY_MS || "60000");
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 60_000;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function apiKeyFromEnv() {
  return String(process.env.SMS_PING_API_KEY || "").trim();
}

function parseJsonBody(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed || trimmed.startsWith("<")) {
    return { parsed: null, parseError: "response is not JSON (HTML or empty)" };
  }
  try {
    return { parsed: JSON.parse(trimmed), parseError: null };
  } catch (error) {
    return { parsed: null, parseError: error.message };
  }
}

export async function sendSmsOnce(message) {
  const apiKey = apiKeyFromEnv();
  if (!apiKey) {
    return { ok: false, status: 0, body: null, error: "SMS_PING_API_KEY is not set" };
  }

  let response;
  try {
    response = await fetch(pingUrl(), {
      method: "POST",
      headers: {
        "X-Sms-Ping-Key": apiKey,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message }),
    });
  } catch (error) {
    return {
      ok: false,
      status: 0,
      body: null,
      error: error.message || String(error),
    };
  }

  const text = await response.text();
  const { parsed, parseError } = parseJsonBody(text);
  if (parseError) {
    const snippet = text.replace(/\s+/g, " ").slice(0, 200);
    return {
      ok: false,
      status: response.status,
      body: null,
      error: `${parseError}; status=${response.status}; body=${snippet}`,
    };
  }

  const success = response.status === 200 && parsed?.success === true;
  return {
    ok: success,
    status: response.status,
    body: parsed,
    error: success ? undefined : `status=${response.status}; body=${JSON.stringify(parsed)}`,
  };
}

export async function sendSmsWithRetries(message, { log } = {}) {
  const attempts = maxAttempts();
  const delayMs = retryDelayMs();
  let last;

  for (let i = 1; i <= attempts; i++) {
    log?.(`SMS attempt ${i}/${attempts}`);
    last = await sendSmsOnce(message);
    if (last.ok) {
      return { ok: true, attempts: i, last };
    }
    log?.(`SMS failed: ${last.error || "unknown"}`);
    if (i < attempts && delayMs > 0) {
      log?.(`Retrying SMS in ${delayMs / 1000}s...`);
      await sleep(delayMs);
    }
  }

  return { ok: false, attempts, last };
}