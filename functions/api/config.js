const DEFAULT_MANIFEST_URL = "/build.json";
const DEFAULT_SUPPORT_EMAIL = "gk991789@gmail.com";
const DEFAULT_FOUNDER_NAME = "Gavnish Kumar";

export async function onRequestOptions() {
  return json({ ok: true }, 200);
}

export async function onRequestGet({ env }) {
  return json({
    manifestUrl: env.BUILD_MANIFEST_URL || DEFAULT_MANIFEST_URL,
    supportEmail: env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL,
    founder: env.FOUNDER_NAME || DEFAULT_FOUNDER_NAME,
    contactEnabled: Boolean(env.RESEND_API_KEY)
  }, 200);
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}
