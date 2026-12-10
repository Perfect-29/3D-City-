const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneInputPattern = /^\+?[\d\s().-]+$/;
const phoneDigitsPattern = /^[1-9]\d{7,14}$/;

export function getSocialPlatformKey(platform) {
  return String(platform || "").trim().toLowerCase().replace(/[^a-z]/g, "");
}

function getPhoneDigits(value, platformKey) {
  const trimmed = value.trim();
  if (platformKey === "whatsapp") {
    const savedLink = trimmed.match(/^https:\/\/wa\.me\/(\d+)\/?$/i);
    if (savedLink) return savedLink[1];
  }
  const phoneValue = platformKey === "phone" ? trimmed.replace(/^tel:/i, "") : trimmed;
  if (!phoneInputPattern.test(phoneValue)) return "";
  const digits = phoneValue.replace(/\D/g, "");
  return phoneDigitsPattern.test(digits) ? digits : "";
}

function normalizeProfileUrl(platformKey, value) {
  const candidate = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  let url;
  try {
    url = new URL(candidate);
  } catch {
    return { url: "", error: "Enter a valid profile URL." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { url: "", error: "Use a secure HTTPS profile URL." };
  }
  if (url.username || url.password) {
    return { url: "", error: "Profile URLs cannot contain credentials." };
  }
  const host = url.hostname.toLowerCase();
  const validHost = platformKey === "linkedin"
    ? host === "linkedin.com" || host === "www.linkedin.com"
    : host === "github.com" || host === "www.github.com";
  if (!validHost || url.pathname === "/" || url.pathname.length < 2) {
    const platform = platformKey === "linkedin" ? "LinkedIn" : "GitHub";
    return { url: "", error: `Enter a ${platform} profile URL.` };
  }
  url.protocol = "https:";
  return { url: url.toString(), error: "" };
}

export function normalizeSocialLink(platform, value) {
  const label = String(platform || "").trim();
  const input = String(value || "").trim();
  const platformKey = getSocialPlatformKey(label);
  if (!label) return { url: "", error: "Add a platform or display label." };
  if (!input) return { url: "", error: "Add a contact detail or URL." };

  if (platformKey === "email") {
    const email = input.replace(/^mailto:/i, "");
    return emailPattern.test(email)
      ? { url: email, error: "" }
      : { url: "", error: "Enter a valid email address." };
  }
  if (platformKey === "whatsapp" || platformKey === "phone") {
    const digits = getPhoneDigits(input, platformKey);
    if (!digits) {
      return {
        url: "",
        error: `Enter an international ${platformKey === "whatsapp" ? "WhatsApp number" : "phone number"} with 8–15 digits, including the country code.`,
      };
    }
    return {
      url: platformKey === "whatsapp" ? `https://wa.me/${digits}` : `tel:+${digits}`,
      error: "",
    };
  }
  if (platformKey === "linkedin" || platformKey === "github") {
    return normalizeProfileUrl(platformKey, input);
  }

  let url;
  try {
    url = new URL(input);
  } catch {
    return { url: "", error: "Enter a valid HTTPS URL." };
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return { url: "", error: "Social links must use HTTP or HTTPS." };
  }
  if (url.username || url.password) {
    return { url: "", error: "Social URLs cannot contain credentials." };
  }
  return { url: url.toString(), error: "" };
}

export function getSocialLinkHref(platform, value) {
  const { url, error } = normalizeSocialLink(platform, value);
  if (error) return "";
  if (getSocialPlatformKey(platform) === "email") return `mailto:${url}`;
  return url;
}

export function getAdminSocialInput(platform, value) {
  const platformKey = getSocialPlatformKey(platform);
  const input = String(value || "").trim();
  if (platformKey === "email") return input.replace(/^mailto:/i, "");
  if (platformKey === "whatsapp") {
    const savedLink = input.match(/^https:\/\/wa\.me\/(\d+)\/?$/i);
    if (savedLink) return `+${savedLink[1]}`;
  }
  if (platformKey === "phone" && /^tel:/i.test(input)) {
    return input.replace(/^tel:/i, "");
  }
  return input;
}
