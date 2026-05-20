const DEFAULT_SUPPORT_EMAIL = "gk991789@gmail.com";
const MAX_IMAGE_COUNT = 4;
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;

export async function onRequestOptions() {
  return json({ ok: true }, 200);
}

export async function onRequestPost({ request, env }) {
  try {
    const form = await request.formData();
    const email = String(form.get("email") || "").trim();
    const title = String(form.get("title") || "").trim();
    const description = String(form.get("description") || "").trim();
    const images = form.getAll("images").filter((file) => file instanceof File && file.size > 0);

    if (!isEmail(email)) return json({ error: "Please enter a valid email address." }, 400);
    if (!title) return json({ error: "Please enter an issue title." }, 400);
    if (!description) return json({ error: "Please enter an issue description." }, 400);
    if (images.length > MAX_IMAGE_COUNT) return json({ error: `Please attach up to ${MAX_IMAGE_COUNT} images.` }, 400);

    for (const image of images) {
      if (!image.type.startsWith("image/")) return json({ error: "Only image attachments are allowed." }, 400);
      if (image.size > MAX_IMAGE_SIZE) return json({ error: `${image.name} is larger than 4 MB.` }, 400);
    }

    const supportEmail = env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL;

    if (!env.RESEND_API_KEY) {
      return json({
        error: "Hosted email is not configured yet.",
        fallback: true,
        supportEmail
      }, 503);
    }

    const attachments = await Promise.all(images.map(async (image) => ({
      filename: image.name || "support-image.png",
      content: arrayBufferToBase64(await image.arrayBuffer())
    })));

    const fromEmail = env.CONTACT_FROM_EMAIL || "Foodie Support <onboarding@resend.dev>";
    const payload = {
      from: fromEmail,
      to: [supportEmail],
      reply_to: email,
      subject: `Foodie support: ${title}`,
      html: buildEmailHtml({ email, title, description }),
      text: `From: ${email}\nTitle: ${title}\n\n${description}`,
      attachments
    };

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      return json({
        error: "Email provider rejected the request.",
        fallback: true,
        supportEmail
      }, 502);
    }

    return json({ ok: true }, 200);
  } catch (error) {
    return json({ error: error.message || "Support request could not be sent." }, 500);
  }
}

function buildEmailHtml({ email, title, description }) {
  return `
    <div style="font-family:Arial,sans-serif;line-height:1.6;color:#172033">
      <h2>Foodie support request</h2>
      <p><strong>From:</strong> ${escapeHtml(email)}</p>
      <p><strong>Title:</strong> ${escapeHtml(title)}</p>
      <p><strong>Description:</strong></p>
      <p>${escapeHtml(description).replaceAll("\n", "<br>")}</p>
    </div>
  `;
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    }
  });
}
