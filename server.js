const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");
const os = require("os");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const SEED_FILE = path.join(ROOT, "data", "db.seed.json");
const DATA_DIR = process.env.DATA_DIR || (process.env.VERCEL ? path.join(os.tmpdir(), "damsyfits") : path.join(ROOT, "data"));
const DB_FILE = path.join(DATA_DIR, "db.json");
const PORT = Number(process.env.PORT || 8090);
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const ADMIN_RESET_TOKEN = process.env.ADMIN_RESET_TOKEN || "";
const sessions = new Map();
const loginAttempts = new Map();

const contact = {
  brand: "DAMSY FITS",
  tagline: "Fashion Store",
  slogan: "Style That Speaks. Confidence That Stays.",
  phone: "07036753758",
  whatsapp: "2347036753758",
  email: "esthereseola22@gmail.com",
  address: "By OUI, Ipetumodu, Osun State",
  hours: {
    weekdays: "Monday - Saturday: 9:00 AM - 6:00 PM",
    sunday: "Sunday: By appointment"
  }
};

const seedProducts = [
  {
    id: "df-native-two-piece",
    slug: "premium-native-two-piece",
    name: "Premium Native Two-Piece",
    category: "Native wear",
    audience: "Unisex",
    price: 45000,
    requestPrice: false,
    sizes: ["S", "M", "L", "XL"],
    colors: ["Black", "Gold", "Cream"],
    fabric: "Polished cotton blend",
    description: "A refined matching set for ceremonies, work events, and stylish everyday dressing.",
    care: "Hand wash or gentle machine wash. Iron inside out.",
    stock: "Available",
    featured: true,
    latest: true,
    images: ["/assets/product-native-photo.png"]
  },
  {
    id: "df-corporate-shirt",
    slug: "tailored-corporate-shirt",
    name: "Tailored Corporate Shirt",
    category: "Corporate wear",
    audience: "Men",
    price: 18000,
    requestPrice: false,
    sizes: ["M", "L", "XL", "XXL"],
    colors: ["White", "Cream", "Charcoal"],
    fabric: "Breathable cotton",
    description: "Clean lines, crisp finishing, and a confident fit for office and formal occasions.",
    care: "Cold wash. Hang dry. Warm iron.",
    stock: "Limited Stock",
    featured: true,
    latest: false,
    images: ["/assets/product-shirt-photo.png"]
  },
  {
    id: "df-elegant-dress",
    slug: "elegant-midi-dress",
    name: "Elegant Midi Dress",
    category: "Dresses",
    audience: "Women",
    price: 32000,
    requestPrice: false,
    sizes: ["S", "M", "L"],
    colors: ["Black", "Wine", "Cream"],
    fabric: "Soft crepe",
    description: "A poised, comfortable dress with a premium finish for church, dinner, and special outings.",
    care: "Dry clean recommended.",
    stock: "Available",
    featured: true,
    latest: true,
    images: ["/assets/product-dress-photo.png"]
  },
  {
    id: "df-custom-fit",
    slug: "custom-style-request",
    name: "Custom Style Request",
    category: "Custom order",
    audience: "Unisex",
    price: null,
    requestPrice: true,
    sizes: ["Made to measure"],
    colors: ["Customer choice"],
    fabric: "Based on request",
    description: "Send a style inspiration, preferred fabric, size, and delivery location for a custom quote.",
    care: "Care instructions depend on selected fabric.",
    stock: "Available",
    featured: false,
    latest: true,
    images: ["/assets/product-custom-photo.png"]
  }
];

async function readSeedData() {
  try {
    return JSON.parse(await fs.readFile(SEED_FILE, "utf8"));
  } catch {
    return { contact, products: seedProducts, enquiries: [], resetRequests: [] };
  }
}

function jsonResponse(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  res.end(body);
}

function setSecurityHeaders(res) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Content-Security-Policy", [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data:",
    "connect-src 'self'",
    "frame-src https://www.google.com",
    "form-action 'self'",
    "base-uri 'self'"
  ].join("; "));
}

function textResponse(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex");
  return `pbkdf2$120000$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  const [scheme, iterations, salt, expected] = String(stored || "").split("$");
  if (scheme !== "pbkdf2" || !iterations || !salt || !expected) return false;
  const actual = crypto.pbkdf2Sync(password, salt, Number(iterations), 64, "sha512");
  return crypto.timingSafeEqual(Buffer.from(actual.toString("hex")), Buffer.from(expected));
}

function safeTextEqual(left, right) {
  const leftBuffer = Buffer.from(String(left || ""), "utf8");
  const rightBuffer = Buffer.from(String(right || ""), "utf8");
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function verifyAdminCredentials(body, db) {
  const username = String(body.username || "").trim();
  const password = String(body.password || "");
  const expectedUsername = ADMIN_USERNAME || db.admin.username;

  if (ADMIN_PASSWORD) {
    return {
      ok: safeTextEqual(username, expectedUsername) && safeTextEqual(password, ADMIN_PASSWORD),
      username: expectedUsername,
      role: db.admin.role || "owner",
      configured: true
    };
  }

  return {
    ok: safeTextEqual(username, db.admin.username) && verifyPassword(password, db.admin.passwordHash),
    username: db.admin.username,
    role: db.admin.role || "owner",
    configured: !process.env.VERCEL
  };
}

async function ensureDb() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DB_FILE);
    const db = JSON.parse(await fs.readFile(DB_FILE, "utf8"));
    if (!db.admin) {
      const initialPassword = ADMIN_PASSWORD || crypto.randomBytes(14).toString("base64url");
      db.admin = {
        username: ADMIN_USERNAME,
        email: db.contact?.email || contact.email,
        role: "owner",
        passwordHash: hashPassword(initialPassword),
        mustChangePassword: !ADMIN_PASSWORD
      };
      await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
      if (!ADMIN_PASSWORD) {
        await fs.writeFile(
          path.join(DATA_DIR, "admin-setup.txt"),
          `DAMSY FITS admin setup\nUsername: ${ADMIN_USERNAME}\nInitial password: ${initialPassword}\nSet ADMIN_PASSWORD before production launch.\n`
        );
      }
    }
    if (process.env.ADMIN_USERNAME && db.admin.username !== ADMIN_USERNAME) {
      db.admin.username = ADMIN_USERNAME;
      await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
    }
    if (process.env.ADMIN_PASSWORD) {
      if (!verifyPassword(process.env.ADMIN_PASSWORD, db.admin.passwordHash)) {
        db.admin.passwordHash = hashPassword(process.env.ADMIN_PASSWORD);
        db.admin.mustChangePassword = false;
        await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
      }
    }
  } catch {
    const seed = await readSeedData();
    const initialPassword = ADMIN_PASSWORD || crypto.randomBytes(14).toString("base64url");
    const db = {
      contact: seed.contact || contact,
      admin: {
        username: ADMIN_USERNAME,
        email: seed.contact?.email || contact.email,
        role: "owner",
        passwordHash: hashPassword(initialPassword),
        mustChangePassword: !ADMIN_PASSWORD
      },
      products: seed.products || seedProducts,
      enquiries: seed.enquiries || [],
      resetRequests: seed.resetRequests || []
    };
    await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
    if (!ADMIN_PASSWORD) {
      await fs.writeFile(
        path.join(DATA_DIR, "admin-setup.txt"),
        `DAMSY FITS admin setup\nUsername: ${ADMIN_USERNAME}\nInitial password: ${initialPassword}\nSet ADMIN_PASSWORD before production launch.\n`
      );
    }
  }
}

async function readDb() {
  await ensureDb();
  return JSON.parse(await fs.readFile(DB_FILE, "utf8"));
}

async function writeDb(db) {
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

function parseCookies(header = "") {
  return Object.fromEntries(header.split(";").map((part) => {
    const [key, ...value] = part.trim().split("=");
    return [key, decodeURIComponent(value.join("=") || "")];
  }).filter(([key]) => key));
}

function getSession(req) {
  const token = parseCookies(req.headers.cookie).damsy_session;
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() - session.createdAt > 1000 * 60 * 60 * 8) {
    sessions.delete(token);
    return null;
  }
  return session;
}

function requireAdmin(req, res) {
  const session = getSession(req);
  if (!session || session.role !== "owner") {
    jsonResponse(res, 401, { error: "Please sign in to continue." });
    return null;
  }
  return session;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 16 * 1024 * 1024) throw new Error("Request is too large.");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function slugify(value) {
  return String(value || "product")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || `product-${Date.now()}`;
}

function normalizeList(value) {
  if (Array.isArray(value)) return value.map(String).map((item) => item.trim()).filter(Boolean);
  return String(value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function cleanImage(value) {
  const image = String(value || "").trim();
  if (!image) return "";
  if (image.startsWith("/assets/")) return image;
  if (image.startsWith("data:image/") && image.length < 6000000) return image;
  return "";
}

function cleanProduct(input, existing = {}) {
  const name = String(input.name || existing.name || "").trim();
  if (!name) throw new Error("Product name is required.");
  const images = Array.isArray(input.images)
    ? input.images.map(cleanImage).filter(Boolean)
    : existing.images || ["/assets/product-custom-photo.png"];

  return {
    id: existing.id || crypto.randomUUID(),
    slug: existing.slug || slugify(name),
    name,
    category: String(input.category || existing.category || "Unisex").trim(),
    audience: String(input.audience || existing.audience || "Unisex").trim(),
    price: input.requestPrice ? null : Number(input.price || 0),
    requestPrice: Boolean(input.requestPrice),
    sizes: normalizeList(input.sizes || existing.sizes),
    colors: normalizeList(input.colors || existing.colors),
    fabric: String(input.fabric || existing.fabric || "").trim(),
    description: String(input.description || existing.description || "").trim(),
    care: String(input.care || existing.care || "").trim(),
    stock: String(input.stock || existing.stock || "Available").trim(),
    featured: Boolean(input.featured),
    latest: Boolean(input.latest),
    images: images.length ? images : ["/assets/product-custom-photo.png"]
  };
}

function cleanEnquiry(input) {
  const name = String(input.name || "").trim();
  const phone = String(input.phone || "").trim();
  if (!name || !phone) throw new Error("Name and phone number are required.");
  return {
    id: crypto.randomUUID(),
    type: String(input.type || "Quote Request").trim(),
    name,
    phone,
    email: String(input.email || "").trim(),
    productName: String(input.productName || "").trim(),
    size: String(input.size || "").trim(),
    color: String(input.color || "").trim(),
    quantity: Number(input.quantity || 1),
    deliveryLocation: String(input.deliveryLocation || "").trim(),
    contactMethod: String(input.contactMethod || "WhatsApp").trim(),
    message: String(input.message || "").trim(),
    inspirationImage: cleanImage(input.inspirationImage),
    status: "New",
    dateSubmitted: new Date().toISOString()
  };
}

async function serveStatic(req, res, pathname) {
  const filePath = pathname === "/" ? path.join(PUBLIC_DIR, "index.html") : path.join(PUBLIC_DIR, pathname);
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(path.resolve(PUBLIC_DIR))) {
    textResponse(res, 403, "Forbidden");
    return;
  }
  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".png": "image/png",
      ".svg": "image/svg+xml; charset=utf-8",
      ".ico": "image/x-icon"
    };
    res.writeHead(200, {
      "Content-Type": types[ext] || "application/octet-stream",
      "Cache-Control": "no-store"
    });
    res.end(data);
  } catch {
    const fallback = await fs.readFile(path.join(PUBLIC_DIR, "index.html"));
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(fallback);
  }
}

async function handleApi(req, res, pathname) {
  const db = await readDb();

  if (req.method === "GET" && pathname === "/api/site") {
    return jsonResponse(res, 200, { contact: db.contact, products: db.products });
  }

  if (req.method === "GET" && pathname === "/api/products") {
    return jsonResponse(res, 200, { products: db.products });
  }

  if (req.method === "GET" && pathname.startsWith("/api/products/")) {
    const key = decodeURIComponent(pathname.split("/").pop());
    const product = db.products.find((item) => item.slug === key || item.id === key);
    return product ? jsonResponse(res, 200, { product }) : jsonResponse(res, 404, { error: "Product not found." });
  }

  if (req.method === "POST" && pathname === "/api/enquiries") {
    try {
      const body = await readBody(req);
      const enquiry = cleanEnquiry(body);
      db.enquiries.unshift(enquiry);
      await writeDb(db);
      return jsonResponse(res, 201, {
        message: "Thank you for contacting DAMSY FITS. Your request has been received. We will get back to you shortly.",
        enquiry
      });
    } catch (error) {
      return jsonResponse(res, 400, { error: error.message });
    }
  }

  if (req.method === "POST" && pathname === "/api/admin/login") {
    const body = await readBody(req);
    const key = req.socket.remoteAddress || "local";
    const attempt = loginAttempts.get(key) || { count: 0, until: 0 };
    if (attempt.until > Date.now()) {
      return jsonResponse(res, 429, { error: "Too many login attempts. Please wait a few minutes." });
    }
    const auth = verifyAdminCredentials(body, db);
    if (!auth.configured) {
      return jsonResponse(res, 503, { error: "Admin password is not configured. Set ADMIN_PASSWORD in Vercel and redeploy." });
    }
    if (auth.ok) {
      const token = crypto.randomBytes(32).toString("hex");
      sessions.set(token, { role: auth.role, username: auth.username, createdAt: Date.now() });
      loginAttempts.delete(key);
      res.setHeader("Set-Cookie", `damsy_session=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800`);
      return jsonResponse(res, 200, { user: { username: auth.username, role: auth.role } });
    }
    attempt.count += 1;
    attempt.until = attempt.count >= 5 ? Date.now() + 1000 * 60 * 10 : 0;
    loginAttempts.set(key, attempt);
    return jsonResponse(res, 401, { error: "Invalid admin details." });
  }

  if (req.method === "POST" && pathname === "/api/admin/logout") {
    const token = parseCookies(req.headers.cookie).damsy_session;
    if (token) sessions.delete(token);
    res.setHeader("Set-Cookie", "damsy_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    return jsonResponse(res, 200, { ok: true });
  }

  if (req.method === "POST" && pathname === "/api/admin/request-reset") {
    const body = await readBody(req);
    db.resetRequests.unshift({
      id: crypto.randomUUID(),
      email: String(body.email || "").trim(),
      dateSubmitted: new Date().toISOString(),
      status: "New"
    });
    await writeDb(db);
    return jsonResponse(res, 200, { message: "Password reset request received. Use the secure reset token configured on the server to set a new password." });
  }

  if (req.method === "POST" && pathname === "/api/admin/reset-password") {
    const body = await readBody(req);
    if (ADMIN_PASSWORD) {
      return jsonResponse(res, 400, { error: "Password reset is disabled while ADMIN_PASSWORD controls the deployed admin login." });
    }
    if (!ADMIN_RESET_TOKEN || body.token !== ADMIN_RESET_TOKEN) {
      return jsonResponse(res, 403, { error: "Reset token is not valid or not configured." });
    }
    if (!String(body.password || "").trim() || String(body.password).length < 10) {
      return jsonResponse(res, 400, { error: "Use at least 10 characters for the new password." });
    }
    db.admin.passwordHash = hashPassword(body.password);
    await writeDb(db);
    return jsonResponse(res, 200, { message: "Admin password updated." });
  }

  if (pathname === "/api/admin/me") {
    const session = requireAdmin(req, res);
    if (!session) return;
    return jsonResponse(res, 200, { user: { username: session.username, role: session.role } });
  }

  if (!pathname.startsWith("/api/admin/")) {
    return jsonResponse(res, 404, { error: "API route not found." });
  }

  const session = requireAdmin(req, res);
  if (!session) return;

  if (req.method === "GET" && pathname === "/api/admin/overview") {
    const newRequests = db.enquiries.filter((item) => item.status === "New").length;
    const pending = db.enquiries.filter((item) => ["Contacted", "Quote Sent", "Pending Payment", "Processing"].includes(item.status)).length;
    const completed = db.enquiries.filter((item) => item.status === "Completed").length;
    const lowStock = db.products.filter((item) => item.stock === "Limited Stock").length;
    return jsonResponse(res, 200, {
      totals: {
        products: db.products.length,
        enquiries: db.enquiries.length,
        newRequests,
        pending,
        completed,
        lowStock
      },
      recent: db.enquiries.slice(0, 6),
      resetRequests: db.resetRequests.slice(0, 5)
    });
  }

  if (req.method === "GET" && pathname === "/api/admin/enquiries") {
    return jsonResponse(res, 200, { enquiries: db.enquiries });
  }

  if (req.method === "PATCH" && pathname.startsWith("/api/admin/enquiries/")) {
    const id = decodeURIComponent(pathname.split("/").pop());
    const body = await readBody(req);
    const enquiry = db.enquiries.find((item) => item.id === id);
    if (!enquiry) return jsonResponse(res, 404, { error: "Request not found." });
    enquiry.status = String(body.status || enquiry.status);
    await writeDb(db);
    return jsonResponse(res, 200, { enquiry });
  }

  if (req.method === "POST" && pathname === "/api/admin/products") {
    try {
      const body = await readBody(req);
      const product = cleanProduct(body);
      const baseSlug = slugify(product.name);
      let slug = baseSlug;
      let index = 2;
      while (db.products.some((item) => item.slug === slug)) {
        slug = `${baseSlug}-${index++}`;
      }
      product.slug = slug;
      db.products.unshift(product);
      await writeDb(db);
      return jsonResponse(res, 201, { product });
    } catch (error) {
      return jsonResponse(res, 400, { error: error.message });
    }
  }

  if ((req.method === "PUT" || req.method === "DELETE") && pathname.startsWith("/api/admin/products/")) {
    const id = decodeURIComponent(pathname.split("/").pop());
    const index = db.products.findIndex((item) => item.id === id);
    if (index === -1) return jsonResponse(res, 404, { error: "Product not found." });
    if (req.method === "DELETE") {
      const [removed] = db.products.splice(index, 1);
      await writeDb(db);
      return jsonResponse(res, 200, { product: removed });
    }
    try {
      const body = await readBody(req);
      db.products[index] = cleanProduct(body, db.products[index]);
      await writeDb(db);
      return jsonResponse(res, 200, { product: db.products[index] });
    } catch (error) {
      return jsonResponse(res, 400, { error: error.message });
    }
  }

  return jsonResponse(res, 404, { error: "API route not found." });
}

async function main() {
  await ensureDb();
  const server = http.createServer(handleRequest);

  server.listen(PORT, () => {
    console.log(`DAMSY FITS website running at http://localhost:${PORT}`);
  });
}

async function handleRequest(req, res) {
  try {
    setSecurityHeaders(res);
    const { pathname } = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (pathname.startsWith("/api/")) return await handleApi(req, res, pathname);
    await serveStatic(req, res, decodeURIComponent(pathname));
  } catch (error) {
    jsonResponse(res, 500, { error: error.message || "Something went wrong." });
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = handleRequest;
