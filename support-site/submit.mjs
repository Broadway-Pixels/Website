const form = document.getElementById("support-form");
const send = form.querySelector('button[type="submit"]');
const status = document.getElementById("send-status");
const category = document.getElementById("request-category");

async function screenshot(file) {
  if (!file?.size) return "";
  if (file.size > 2097152 || !["image/jpeg", "image/png"].includes(file.type)) {
    throw new Error("Choose a PNG or JPEG up to 2 MB.");
  }
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const jpeg = canvas.toDataURL("image/jpeg", 0.84).split(",")[1];
  if (!jpeg || jpeg.length > 1400000) throw new Error("Crop the screenshot and try again.");
  return jpeg;
}

function requestDetails() {
  const data = Object.fromEntries(new FormData(form));
  const contact = {name: data.name, email: data.email};
  if (data.category === "Account Deletion") {
    return ["/api/deletion-requests", {
      ...contact, game: data.game === "other" ? data.otherGame : data.game,
      details: data.details, acknowledged: data.acknowledged === "on", website: data.company,
    }];
  }
  const project = data.category === "Music" ? "Music" : data.category ? "Projects" : "General";
  const product = data.product === "_other" ? "Other product" : data.product;
  const topic = [data.category || "General", product, data.reason].filter(Boolean).join(" · ");
  return ["/api/support", {...contact, project, topic, message: data.message, link: data.link, company: data.company}];
}

let lastPayload = "";
let requestId;
let sending = false;
send.disabled = false;
form.addEventListener("submit", async event => {
  event.preventDefault();
  if (sending || !form.reportValidity()) return;
  const challengeToken = new FormData(form).get("cf-turnstile-response");
  if (!challengeToken) {
    status.textContent = "Complete the security check before sending.";
    return;
  }
  const [endpoint, submission] = requestDetails();
  const original = JSON.stringify([endpoint, submission]);
  const file = form.elements.screenshot?.files[0];
  sending = true;
  send.disabled = true;
  if (category.value === "Themes" && file) {
    try {
      submission.screenshot = await screenshot(file);
    } catch (error) {
      status.textContent = error instanceof DOMException ? "Choose a valid PNG or JPEG." : error.message;
      sending = false;
      send.disabled = false;
      return;
    }
  }
  const snapshot = JSON.stringify([endpoint, submission]);
  if (snapshot !== lastPayload) {
    requestId = crypto.randomUUID();
    lastPayload = snapshot;
  }
  send.textContent = "Sending…";
  status.textContent = "Sending your request…";
  try {
    const response = await fetch(endpoint, {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({...submission, requestId, challengeToken}), credentials: "omit",
    });
    const result = await response.json();
    if (!response.ok) {
      status.textContent = result.message || "Your request could not be sent. Please try again.";
      return;
    }
    if (!/^B\d{10}$/.test(result.ticketId)) {
      status.textContent = submission.company || submission.website ? "Request received." : "We could not confirm receipt. Please try again.";
      return;
    }
    status.textContent = "Request received. Your ticket number is " + result.ticketId + ".";
    const tickets = document.createElement("a");
    tickets.href = "https://broadwaypixels.com/account";
    tickets.textContent = "View my tickets";
    status.append(" ", tickets);
    if (JSON.stringify(requestDetails()) === original && form.elements.screenshot?.files[0] === file) {
      form.reset();
      category.dispatchEvent(new Event("change"));
    }
    lastPayload = "";
  } catch {
    const link = document.createElement("a");
    link.href = "mailto:support@broadwaypixels.com";
    link.textContent = "support@broadwaypixels.com";
    status.replaceChildren("We could not confirm receipt. Try again or email ", link, ".");
  } finally {
    window.turnstile?.reset();
    sending = false;
    send.disabled = false;
    send.textContent = "Send";
  }
});
