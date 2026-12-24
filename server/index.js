import "dotenv/config";
import compression from "compression";
import { createServer } from "node:http";
import { existsSync, mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { extname } from "node:path";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { Server as SocketServer } from "socket.io";
import {
  closeDatabase,
  database,
  execute,
  initializeDatabase,
  many,
  one,
} from "./database.js";
import { MENU_CATEGORIES } from "../src/menuCategories.js";
import { getMenuItemPath } from "../src/menuSlug.js";
import { EDITORIAL_ARTICLES } from "../src/editorialArticles.js";
import {
  bootstrapAdmin,
  clearSessionCookie,
  createSession,
  getSessionUser,
  hashPassword,
  hashSessionToken,
  readSessionToken,
  requireAdmin,
  requireAuth,
  requireStaffOrAdmin,
  requestPasswordReset,
  resetPasswordWithToken,
  sessionCookie,
  verifyPassword,
} from "./auth.js";

const isProduction =
  process.env.NODE_ENV === "production" ||
  process.argv.includes("--production");
const projectRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
const distDirectory = resolve(projectRoot, "dist");
const indexFile = resolve(distDirectory, "index.html");
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}
if (isProduction && !existsSync(indexFile)) {
  throw new Error(
    "Production build not found. Run `npm run build` before `npm start`.",
  );
}

await initializeDatabase();
await bootstrapAdmin();

const app = express();
const httpServer = createServer(app);
const io = new SocketServer(httpServer);
const uploadsDirectory = resolve(projectRoot, "public", "uploads");
mkdirSync(uploadsDirectory, { recursive: true });
const menuImageUpload = multer({
  storage: multer.diskStorage({
    destination: uploadsDirectory,
    filename: (_request, file, callback) => {
      const extension = extname(file.originalname).toLowerCase();
      callback(null, `${randomUUID()}${extension}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (
      ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.mimetype,
      )
    ) {
      callback(null, true);
    } else {
      callback(new Error("Chỉ hỗ trợ ảnh JPEG, PNG, WEBP hoặc GIF."));
    }
  },
});
function getVietnamDateTime() {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date())
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

function getVietnamDate(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function shiftVietnamDate(date, offsetDays) {
  const [year, month, day] = date.split("-").map(Number);
  const shiftedDate = new Date(Date.UTC(year, month - 1, day));
  shiftedDate.setUTCDate(shiftedDate.getUTCDate() + offsetDays);
  return shiftedDate.toISOString().slice(0, 10);
}

function getVietnamRegistrationEnd(date = getVietnamDate()) {
  const [year, month, day] = date.split("-").map(Number);
  const registrationEnd = new Date(Date.UTC(year, month - 1, day));
  registrationEnd.setUTCDate(registrationEnd.getUTCDate() + 6);
  return registrationEnd.toISOString().slice(0, 10);
}

function getVietnamScheduleStart(date = getVietnamDate()) {
  const [year, month, day] = date.split("-").map(Number);
  const scheduleStart = new Date(Date.UTC(year, month - 1, day));
  scheduleStart.setUTCDate(scheduleStart.getUTCDate() - 2);
  return scheduleStart.toISOString().slice(0, 10);
}

function toUtcSqlDateTime(date) {
  return date.toISOString().slice(0, 23).replace("T", " ");
}

async function getStaffAttendance(shiftId) {
  return one(
    `
    SELECT id, user_id AS userId,
      DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
      TIME_FORMAT(start_time, '%H:%i') AS startTime,
      TIME_FORMAT(end_time, '%H:%i') AS endTime,
      DATE_FORMAT(check_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkInAt,
      DATE_FORMAT(check_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkOutAt,
      IF(check_in_at IS NOT NULL AND check_out_at IS NOT NULL,
        TIMESTAMPDIFF(MINUTE, check_in_at, check_out_at), NULL) AS workedMinutes,
      is_approved AS isApproved,
      is_completed AS isCompleted
    FROM staff_shifts
    WHERE id = ?
  `,
    [shiftId],
  );
}

app.disable("x-powered-by");

// Trên VPS, ứng dụng thường chạy sau Nginx/Caddy. Nếu không tin proxy, mọi
// người dùng sẽ chung một IP (127.0.0.1) và giới hạn đăng nhập/đặt lại mật khẩu
// sẽ chặn tất cả mọi người cùng lúc. Mặc định chỉ tin proxy chạy trên cùng máy.
app.set("trust proxy", parseTrustProxy(process.env.TRUST_PROXY ?? "loopback"));
app.use(compression());
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        "frame-src": [
          "'self'",
          "https://www.google.com",
          "https://*.google.com",
        ],
        "default-src": ["'self'"],
        "style-src": [
          "'self'",
          "'unsafe-inline'",
          "https://fonts.googleapis.com",
        ],
        "font-src": ["'self'", "https://fonts.gstatic.com"],
        "img-src": ["'self'", "data:", "https://images.unsplash.com"],
        "connect-src": ["'self'", "ws:", "wss:"],
      },
    },
  }),
);
app.use(express.json({ limit: "32kb" }));
app.use("/uploads", express.static(uploadsDirectory, { maxAge: "7d" }));

app.use("/api/auth", (_request, response, next) => {
  response.setHeader("Cache-Control", "no-store");
  next();
});
app.use("/api", (request, response, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    request.get("x-requested-with") !== "XMLHttpRequest"
  ) {
    response.status(403).json({ error: "Yêu cầu không hợp lệ." });
    return;
  }
  next();
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Bạn đã thử quá nhiều lần. Vui lòng chờ và thử lại." },
});
const forgotPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error:
      "Bạn đã yêu cầu đặt lại mật khẩu quá nhiều lần. Vui lòng thử lại sau.",
  },
});
const resetPasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    error: "Bạn đã thử đặt mật khẩu mới quá nhiều lần. Vui lòng thử lại sau.",
  },
});
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Bạn đã tạo quá nhiều tài khoản. Vui lòng thử lại sau." },
});
const chatWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Bạn đang gửi quá nhanh. Vui lòng chờ một chút." },
});
const pageViewLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 90,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Đã ghi nhận quá nhiều lượt xem. Vui lòng thử lại sau." },
});
const orderWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Bạn đang đặt món quá nhanh. Vui lòng thử lại sau." },
});

const asyncRoute = (handler) => (request, response, next) => {
  Promise.resolve(handler(request, response, next)).catch(next);
};

const menuItemSelect = `
  SELECT id, name, category, description, introduction, price, image,
    image_alt AS imageAlt, gallery_images AS galleryImages,
    best_seller AS bestSeller
  FROM menu_items
`;

function validateMenuItem(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const category = typeof body?.category === "string" ? body.category : "";
  const description =
    typeof body?.description === "string" ? body.description.trim() : "";
  const introduction =
    typeof body?.introduction === "string" ? body.introduction.trim() : "";
  const price = body?.price;
  const bestSeller = body?.bestSeller === true;
  const galleryImages = body?.galleryImages;

  if (name.length < 2 || name.length > 120) {
    return { error: "Tên món cần có từ 2 đến 120 ký tự." };
  }
  if (!MENU_CATEGORIES.some((item) => item.value === category)) {
    return { error: "Vui lòng chọn một danh mục sản phẩm hợp lệ." };
  }
  if (description.length < 2 || description.length > 500) {
    return { error: "Mô tả cần có từ 2 đến 500 ký tự." };
  }
  if (introduction.length < 1001 || introduction.length > 5000) {
    return {
      error: "Phần giới thiệu cần có ít nhất 1.001 và tối đa 5.000 ký tự.",
    };
  }
  if (!Number.isSafeInteger(price) || price < 0 || price > 100_000_000) {
    return { error: "Giá món cần là số nguyên từ 0 đến 100.000.000." };
  }
  if (!Array.isArray(galleryImages) || galleryImages.length !== 3) {
    return { error: "Mỗi món cần có đúng 3 hình ảnh." };
  }

  const validatedGallery = [];
  for (const galleryImage of galleryImages) {
    const url =
      typeof galleryImage?.url === "string" ? galleryImage.url.trim() : "";
    const alt =
      typeof galleryImage?.alt === "string" ? galleryImage.alt.trim() : "";
    if (url.length > 1000 || alt.length < 2 || alt.length > 250) {
      return {
        error: "Vui lòng nhập đủ đường dẫn và mô tả cho cả 3 hình ảnh.",
      };
    }

    if (!/^https?:\/\//i.test(url) && !/^\/uploads\//.test(url)) {
      return { error: "Đường dẫn hình ảnh không hợp lệ." };
    }
    validatedGallery.push({ url, alt });
  }
  if (new Set(validatedGallery.map(({ url }) => url)).size !== 3) {
    return { error: "Ba hình ảnh cần có đường dẫn khác nhau." };
  }

  return {
    value: {
      name,
      category,
      description,
      introduction,
      price,
      bestSeller,
      galleryImages: validatedGallery,
    },
  };
}

function normalizeMenuItem(item) {
  return {
    ...item,
    galleryImages:
      typeof item.galleryImages === "string"
        ? JSON.parse(item.galleryImages)
        : item.galleryImages,
  };
}

function setSessionCookie(response, token, expiresAt) {
  response.setHeader(
    "Set-Cookie",
    sessionCookie(token, expiresAt, isProduction),
  );
}

async function getUserById(id) {
  return await one(
    `
    SELECT id, name, email, role
    FROM users
    WHERE id = ?
  `,
    [id],
  );
}

async function getPostById(id) {
  const post = await one(
    `
    SELECT posts.id, posts.content, posts.created_at AS createdAt,
      users.id AS userId, users.name AS authorName, users.role AS authorRole
    FROM posts
    JOIN users ON users.id = posts.user_id
    WHERE posts.id = ?
  `,
    [id],
  );
  if (!post) return null;

  const comments = await many(
    `
    SELECT comments.id, comments.message, comments.created_at AS createdAt,
      users.id AS userId, users.name AS authorName, users.role AS authorRole
    FROM comments
    JOIN users ON users.id = comments.user_id
    WHERE comments.post_id = ?
    ORDER BY comments.id
  `,
    [id],
  );

  return {
    id: post.id,
    content: post.content,
    createdAt: post.createdAt,
    author: { id: post.userId, name: post.authorName, role: post.authorRole },
    comments: comments.map((comment) => ({
      id: comment.id,
      message: comment.message,
      createdAt: comment.createdAt,
      author: {
        id: comment.userId,
        name: comment.authorName,
        role: comment.authorRole,
      },
    })),
  };
}

async function authenticateSocket(socket, next) {
  try {
    const cookies = socket.handshake.headers.cookie ?? "";
    const token = cookies
      .split(";")
      .map((cookie) => cookie.trim())
      .find((cookie) => cookie.startsWith("moc_session="))
      ?.slice("moc_session=".length);
    socket.data.user = await getSessionUser(
      token ? decodeURIComponent(token) : null,
    );
    next();
  } catch (error) {
    next(error);
  }
}

io.use(authenticateSocket);
io.on("connection", (socket) => {
  socket.join("chat");
  if (socket.data.user?.role === "admin") {
    socket.join("staff-shift:admins");
  } else if (socket.data.user?.role === "staff") {
    socket.join(`staff-shift:user:${socket.data.user.id}`);
  }
});

app.post(
  "/api/auth/forgot-password",
  forgotPasswordLimiter,
  asyncRoute(async (request, response) => {
    const email =
      typeof request.body?.email === "string" ? request.body.email : "";
    await requestPasswordReset(email);
    response.json({
      message:
        "Nếu email tồn tại trong hệ thống, liên kết đặt lại mật khẩu đã được tạo.",
    });
  }),
);

app.post(
  "/api/auth/reset-password",
  resetPasswordLimiter,
  asyncRoute(async (request, response) => {
    const token =
      typeof request.body?.token === "string" ? request.body.token : "";
    const newPassword =
      typeof request.body?.newPassword === "string"
        ? request.body.newPassword
        : "";

    const result = await resetPasswordWithToken(token, newPassword);
    if (result.error) {
      response.status(400).json({ error: result.error });
      return;
    }

    response.json({
      message:
        "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới.",
    });
  }),
);

app.get(
  "/api/auth/me",
  asyncRoute(async (request, response) => {
    response.json({ user: await getSessionUser(readSessionToken(request)) });
  }),
);

app.post(
  "/api/analytics/page-view",
  pageViewLimiter,
  asyncRoute(async (request, response) => {
    const rawPath = request.body?.path;
    if (
      typeof rawPath !== "string" ||
      !rawPath.startsWith("/") ||
      rawPath.length > 500
    ) {
      response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
      return;
    }

    let path;
    try {
      const parsedPath = new URL(rawPath, "http://localhost");
      if (parsedPath.origin !== "http://localhost") {
        response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
        return;
      }
      path = parsedPath.pathname;
    } catch {
      response.status(400).json({ error: "Đường dẫn trang không hợp lệ." });
      return;
    }

    if (path.length > 300) {
      response.status(400).json({ error: "Đường dẫn trang quá dài." });
      return;
    }
    if (/^\/(admin|login|chat|shifts|orders|payroll)(\/|$)/.test(path)) {
      response.status(204).end();
      return;
    }

    await execute(
      `
      INSERT INTO site_page_views (view_date, path, views)
      VALUES (?, ?, 1)
      ON DUPLICATE KEY UPDATE views = views + 1
    `,
      [getVietnamDate(), path],
    );
    response.status(204).end();
  }),
);

app.post(
  "/api/auth/register",
  registrationLimiter,
  asyncRoute(async (request, response) => {
    const name =
      typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";

    if (name.length < 2 || name.length > 60) {
      response.status(400).json({ error: "Tên cần có từ 2 đến 60 ký tự." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      response.status(400).json({ error: "Vui lòng nhập email hợp lệ." });
      return;
    }
    if (password.length < 10 || password.length > 128) {
      response
        .status(400)
        .json({ error: "Mật khẩu cần có từ 10 đến 128 ký tự." });
      return;
    }

    const passwordHash = await hashPassword(password);
    let result;
    try {
      result = await execute(
        `
        INSERT INTO users (name, email, role, password_hash)
        VALUES (?, ?, 'customer', ?)
      `,
        [name, email, passwordHash],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response.status(409).json({ error: "Email này đã được đăng ký." });
        return;
      }
      throw error;
    }

    const user = await getUserById(result.insertId);
    const session = await createSession(user.id);
    setSessionCookie(response, session.token, session.expiresAt);
    response.status(201).json({ user });
  }),
);

app.post(
  "/api/auth/login",
  loginLimiter,
  asyncRoute(async (request, response) => {
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";
    const account = await one(
      `
      SELECT id, password_hash AS passwordHash
      FROM users
      WHERE email = ?
    `,
      [email],
    );

    if (
      !account?.passwordHash ||
      !(await verifyPassword(password, account.passwordHash))
    ) {
      response
        .status(401)
        .json({ error: "Email hoặc mật khẩu không chính xác." });
      return;
    }

    const user = await getUserById(account.id);
    const session = await createSession(user.id);
    setSessionCookie(response, session.token, session.expiresAt);
    response.json({ user });
  }),
);

app.post(
  "/api/auth/logout",
  requireAuth,
  asyncRoute(async (request, response) => {
    await execute("DELETE FROM sessions WHERE token_hash = ?", [
      hashSessionToken(request.sessionToken),
    ]);
    response.setHeader("Set-Cookie", clearSessionCookie(isProduction));
    response.status(204).end();
  }),
);

app.get(
  "/api/menu",
  asyncRoute(async (_request, response) => {
    const items = await many(`
    SELECT id, name, category, description, introduction, price, image,
      image_alt AS imageAlt,
      gallery_images AS galleryImages,
      best_seller AS bestSeller
    FROM menu_items
    ORDER BY sort_order, id
  `);
    response.json(items.map(normalizeMenuItem));
  }),
);

app.post(
  "/api/orders",
  orderWriteLimiter,
  asyncRoute(async (request, response) => {
    const sessionUser = await getSessionUser(readSessionToken(request));
    const customerName =
      typeof request.body?.customerName === "string"
        ? request.body.customerName.trim()
        : (sessionUser?.name ?? "");
    const customerPhone =
      typeof request.body?.customerPhone === "string"
        ? request.body.customerPhone.trim()
        : "";
    const phoneDigits = customerPhone.replace(/\D/g, "");
    const fulfillment = request.body?.fulfillment;
    const tableNumber =
      typeof request.body?.tableNumber === "string"
        ? request.body.tableNumber.trim()
        : "";
    const requestedItems = request.body?.items;

    if (customerName.length < 2 || customerName.length > 120) {
      response
        .status(400)
        .json({ error: "Tên người nhận cần có từ 2 đến 120 ký tự." });
      return;
    }
    if (!/^[+\d().\s-]{7,40}$/.test(customerPhone) || phoneDigits.length < 7) {
      response
        .status(400)
        .json({ error: "Vui lòng nhập số điện thoại hợp lệ." });
      return;
    }
    if (!["dine_in", "takeaway"].includes(fulfillment)) {
      response
        .status(400)
        .json({ error: "Vui lòng chọn tại quán hoặc mang đi." });
      return;
    }
    if (
      fulfillment === "dine_in" &&
      (tableNumber.length < 1 || tableNumber.length > 20)
    ) {
      response
        .status(400)
        .json({ error: "Vui lòng nhập số bàn từ 1 đến 20 ký tự." });
      return;
    }
    if (
      !Array.isArray(requestedItems) ||
      requestedItems.length < 1 ||
      requestedItems.length > 30
    ) {
      response.status(400).json({ error: "Đơn hàng cần có từ 1 đến 30 món." });
      return;
    }

    const quantities = new Map();
    for (const requestedItem of requestedItems) {
      const menuItemId = requestedItem?.menuItemId;
      const quantity = requestedItem?.quantity;
      if (
        !Number.isSafeInteger(menuItemId) ||
        menuItemId < 1 ||
        !Number.isSafeInteger(quantity) ||
        quantity < 1 ||
        quantity > 20 ||
        quantities.has(menuItemId)
      ) {
        response
          .status(400)
          .json({ error: "Danh sách món trong đơn không hợp lệ." });
        return;
      }
      quantities.set(menuItemId, quantity);
    }

    const menuItemIds = [...quantities.keys()];
    const placeholders = menuItemIds.map(() => "?").join(", ");
    const menuItems = await many(
      `SELECT id, name, price FROM menu_items WHERE id IN (${placeholders})`,
      menuItemIds,
    );
    if (menuItems.length !== menuItemIds.length) {
      response
        .status(400)
        .json({ error: "Một hoặc nhiều món không còn trong thực đơn." });
      return;
    }

    const orderItems = menuItems.map((menuItem) => ({
      name: menuItem.name,
      quantity: quantities.get(Number(menuItem.id)),
      unitPrice: Number(menuItem.price),
    }));
    const total = orderItems.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );
    if (!Number.isSafeInteger(total) || total < 1 || total > 4_294_967_295) {
      response
        .status(400)
        .json({ error: "Tổng giá trị đơn hàng không hợp lệ." });
      return;
    }

    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        `INSERT INTO orders
          (user_id, customer_name, customer_phone, fulfillment, table_number, status, total)
          VALUES (?, ?, ?, ?, ?, 'awaiting_payment', ?)`,
        [
          sessionUser?.id ?? null,
          customerName,
          customerPhone,
          fulfillment,
          fulfillment === "dine_in" ? tableNumber : null,
          total,
        ],
      );
      for (const item of orderItems) {
        await connection.execute(
          `INSERT INTO order_items (order_id, item_name, quantity, unit_price)
           VALUES (?, ?, ?, ?)`,
          [result.insertId, item.name, item.quantity, item.unitPrice],
        );
      }
      await connection.commit();
      response.status(201).json({
        id: Number(result.insertId),
        status: "awaiting_payment",
        total,
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }),
);

app.get(
  "/api/orders",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orders = await many(`
      SELECT id, customer_name AS customerName, customer_phone AS customerPhone,
        fulfillment, table_number AS tableNumber, status, total,
        created_at AS createdAt
      FROM orders
      ORDER BY FIELD(status, 'awaiting_payment', 'pending', 'preparing', 'completed'),
        created_at DESC, id DESC
      LIMIT 100
    `);
    const orderIds = orders.map((order) => Number(order.id));
    const orderItems = orderIds.length
      ? await many(
          `SELECT order_id AS orderId, item_name AS name, quantity,
            unit_price AS unitPrice
          FROM order_items
          WHERE order_id IN (${orderIds.map(() => "?").join(", ")})
          ORDER BY id`,
          orderIds,
        )
      : [];
    const itemsByOrder = new Map();
    for (const item of orderItems) {
      const orderId = Number(item.orderId);
      const items = itemsByOrder.get(orderId) ?? [];
      items.push({
        name: item.name,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      });
      itemsByOrder.set(orderId, items);
    }
    const [revenue, completedTransactions] =
      request.user.role === "admin"
        ? await Promise.all([
            one(`
            SELECT COALESCE(SUM(total), 0) AS total,
              COUNT(*) AS completedOrders
            FROM orders
            WHERE status = 'completed'
          `),
            many(`
            SELECT id, customer_name AS customerName,
              customer_phone AS customerPhone, fulfillment,
              table_number AS tableNumber, total, created_at AS createdAt
            FROM orders
            WHERE status = 'completed'
            ORDER BY created_at DESC, id DESC
            LIMIT 100
          `),
          ])
        : [null, null];

    response.setHeader("Cache-Control", "no-store");
    response.json({
      orders: orders.map((order) => ({
        ...order,
        id: Number(order.id),
        total: Number(order.total),
        items: itemsByOrder.get(Number(order.id)) ?? [],
      })),
      revenue: revenue
        ? {
            total: Number(revenue.total),
            completedOrders: Number(revenue.completedOrders),
            transactions: completedTransactions.map((transaction) => ({
              ...transaction,
              id: Number(transaction.id),
              total: Number(transaction.total),
            })),
          }
        : null,
    });
  }),
);

app.get(
  "/api/admin/revenue",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const month = request.query.month;
    if (
      typeof month !== "string" ||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
      Number(month.slice(0, 4)) < 1000 ||
      Number(month.slice(0, 4)) > 9998
    ) {
      response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
      return;
    }

    const year = month.slice(0, 4);
    const [daily, monthly] = await Promise.all([
      many(
        `
        SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m-%d') AS period,
          COALESCE(SUM(total), 0) AS total, COUNT(*) AS orderCount
        FROM orders
        WHERE status = 'completed'
          AND DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m') = ?
        GROUP BY DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m-%d')
        ORDER BY period
      `,
        [month],
      ),
      many(
        `
        SELECT DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m') AS period,
          COALESCE(SUM(total), 0) AS total, COUNT(*) AS orderCount
        FROM orders
        WHERE status = 'completed'
          AND DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y') = ?
        GROUP BY DATE_FORMAT(DATE_ADD(created_at, INTERVAL 7 HOUR), '%Y-%m')
        ORDER BY period
      `,
        [year],
      ),
    ]);

    response.setHeader("Cache-Control", "no-store");
    response.json({
      month,
      year,
      daily: daily.map((item) => ({
        period: item.period,
        total: Number(item.total),
        orderCount: Number(item.orderCount),
      })),
      monthly: monthly.map((item) => ({
        period: item.period,
        total: Number(item.total),
        orderCount: Number(item.orderCount),
      })),
    });
  }),
);

app.patch(
  "/api/orders/:orderId/status",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const orderId = Number(request.params.orderId);
    const nextStatus = request.body?.status;
    if (!Number.isSafeInteger(orderId) || orderId < 1) {
      response.status(400).json({ error: "Đơn hàng không hợp lệ." });
      return;
    }
    if (!["pending", "preparing", "completed"].includes(nextStatus)) {
      response.status(400).json({ error: "Trạng thái đơn hàng không hợp lệ." });
      return;
    }

    const existing = await one("SELECT status FROM orders WHERE id = ?", [
      orderId,
    ]);
    if (!existing) {
      response.status(404).json({ error: "Không tìm thấy đơn hàng." });
      return;
    }
    const allowedNextStatus = {
      awaiting_payment: "pending",
      pending: "preparing",
      preparing: "completed",
    }[existing.status];
    if (nextStatus !== allowedNextStatus) {
      response
        .status(409)
        .json({
          error: "Đơn hàng đã được cập nhật hoặc không thể đổi trạng thái này.",
        });
      return;
    }

    const result = await execute(
      "UPDATE orders SET status = ? WHERE id = ? AND status = ?",
      [nextStatus, orderId, existing.status],
    );
    if (result.affectedRows !== 1) {
      response
        .status(409)
        .json({ error: "Đơn hàng vừa được cập nhật bởi người khác." });
      return;
    }
    response.json({ id: orderId, status: nextStatus });
  }),
);

app.get(
  "/api/menu/:menuId/reviews",
  asyncRoute(async (request, response) => {
    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }

    const menuItem = await one("SELECT id FROM menu_items WHERE id = ?", [
      menuId,
    ]);
    if (!menuItem) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const [reviews, summary, currentUser] = await Promise.all([
      many(
        `
        SELECT menu_reviews.id, menu_reviews.rating, menu_reviews.content,
          menu_reviews.created_at AS createdAt,
          users.name AS authorName
        FROM menu_reviews
        JOIN users ON users.id = menu_reviews.user_id
        WHERE menu_reviews.menu_item_id = ?
        ORDER BY menu_reviews.created_at DESC, menu_reviews.id DESC
        LIMIT 50
      `,
        [menuId],
      ),
      one(
        `
        SELECT COUNT(*) AS totalReviews, AVG(rating) AS averageRating
        FROM menu_reviews
        WHERE menu_item_id = ?
      `,
        [menuId],
      ),
      getSessionUser(readSessionToken(request)),
    ]);

    const ownReview =
      currentUser?.role === "customer"
        ? await one(
            `
          SELECT id, rating, content
          FROM menu_reviews
          WHERE menu_item_id = ? AND user_id = ?
        `,
            [menuId, currentUser.id],
          )
        : null;

    response.setHeader("Cache-Control", "no-store");
    response.json({
      reviews,
      totalReviews: Number(summary.totalReviews),
      averageRating: summary.averageRating ? Number(summary.averageRating) : 0,
      ownReview,
    });
  }),
);

app.post(
  "/api/menu/:menuId/reviews",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    if (request.user.role !== "customer") {
      response
        .status(403)
        .json({ error: "Chỉ tài khoản khách hàng mới có thể đánh giá món." });
      return;
    }

    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }
    const menuItem = await one("SELECT id FROM menu_items WHERE id = ?", [
      menuId,
    ]);
    if (!menuItem) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const rating = request.body?.rating;
    const content =
      typeof request.body?.content === "string"
        ? request.body.content.trim()
        : "";
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      response.status(400).json({ error: "Điểm đánh giá cần từ 1 đến 5 sao." });
      return;
    }
    if (content.length < 3 || content.length > 600) {
      response
        .status(400)
        .json({ error: "Nhận xét cần có từ 3 đến 600 ký tự." });
      return;
    }

    await execute(
      `
      INSERT INTO menu_reviews (menu_item_id, user_id, rating, content)
      VALUES (?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        rating = VALUES(rating),
        content = VALUES(content),
        updated_at = CURRENT_TIMESTAMP
    `,
      [menuId, request.user.id, rating, content],
    );

    const review = await one(
      `
      SELECT menu_reviews.id, menu_reviews.rating, menu_reviews.content,
        menu_reviews.created_at AS createdAt, users.name AS authorName
      FROM menu_reviews
      JOIN users ON users.id = menu_reviews.user_id
      WHERE menu_reviews.menu_item_id = ? AND menu_reviews.user_id = ?
    `,
      [menuId, request.user.id],
    );
    response.status(201).json(review);
  }),
);

app.post(
  "/api/admin/menu/upload-image",
  requireAuth,
  requireAdmin,
  menuImageUpload.single("image"),
  asyncRoute(async (request, response) => {
    if (!request.file) {
      response.status(400).json({ error: "Vui lòng chọn một hình ảnh." });
      return;
    }
    response.status(201).json({
      url: `/uploads/${request.file.filename}`,
      originalName: request.file.originalname,
    });
  }),
);

app.post(
  "/api/admin/menu",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const validation = validateMenuItem(request.body);
    if (validation.error) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const {
      name,
      category,
      description,
      introduction,
      price,
      bestSeller,
      galleryImages,
    } = validation.value;
    const [mainImage] = galleryImages;

    let result;
    try {
      result = await execute(
        `
        INSERT INTO menu_items
          (name, category, description, introduction, price, image, image_alt,
            gallery_images, best_seller, sort_order)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(MAX(sort_order), 0) + 1
        FROM menu_items
      `,
        [
          name,
          category,
          description,
          introduction,
          price,
          mainImage.url,
          mainImage.alt,
          JSON.stringify(galleryImages),
          bestSeller,
        ],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response
          .status(409)
          .json({ error: "Tên món này đã có trong thực đơn." });
        return;
      }
      throw error;
    }

    const item = await one(`${menuItemSelect} WHERE id = ?`, [result.insertId]);
    response.status(201).json(normalizeMenuItem(item));
  }),
);

app.put(
  "/api/admin/menu/:menuId",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const menuId = Number(request.params.menuId);
    if (!Number.isSafeInteger(menuId) || menuId < 1) {
      response.status(400).json({ error: "Món ăn không hợp lệ." });
      return;
    }
    const existing = await one("SELECT id FROM menu_items WHERE id = ?", [
      menuId,
    ]);
    if (!existing) {
      response.status(404).json({ error: "Không tìm thấy món ăn." });
      return;
    }

    const validation = validateMenuItem(request.body);
    if (validation.error) {
      response.status(400).json({ error: validation.error });
      return;
    }
    const {
      name,
      category,
      description,
      introduction,
      price,
      bestSeller,
      galleryImages,
    } = validation.value;
    const [mainImage] = galleryImages;
    try {
      await execute(
        `
        UPDATE menu_items
        SET name = ?, category = ?, description = ?, introduction = ?,
          price = ?, image = ?, image_alt = ?, gallery_images = ?,
          best_seller = ?
        WHERE id = ?
      `,
        [
          name,
          category,
          description,
          introduction,
          price,
          mainImage.url,
          mainImage.alt,
          JSON.stringify(galleryImages),
          bestSeller,
          menuId,
        ],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response
          .status(409)
          .json({ error: "Tên món này đã có trong thực đơn." });
        return;
      }
      throw error;
    }

    const updatedItem = await one(`${menuItemSelect} WHERE id = ?`, [menuId]);
    response.json(normalizeMenuItem(updatedItem));
  }),
);

app.get(
  "/api/locations",
  asyncRoute(async (_request, response) => {
    const locations = await many(`
    SELECT id, name, address, city, phone,
      opening_hours AS openingHours, amenities
    FROM locations
    ORDER BY id
  `);
    response.json(
      locations.map((location) => ({
        ...location,
        amenities:
          typeof location.amenities === "string"
            ? JSON.parse(location.amenities)
            : location.amenities,
      })),
    );
  }),
);

app.get(
  "/api/comments",
  asyncRoute(async (_request, response) => {
    const comments = await many(`
    SELECT comments.id, comments.name, comments.message,
      comments.created_at AS createdAt
    FROM comments
    WHERE comments.post_id IS NULL
    ORDER BY comments.id DESC
    LIMIT 50
  `);
    response.json(comments);
  }),
);

app.post(
  "/api/comments",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const message =
      typeof request.body?.message === "string"
        ? request.body.message.trim()
        : "";
    if (message.length < 2 || message.length > 600) {
      response
        .status(400)
        .json({ error: "Bình luận cần có từ 2 đến 600 ký tự." });
      return;
    }

    const result = await execute(
      `
      INSERT INTO comments (name, message, user_id)
      VALUES (?, ?, ?)
    `,
      [request.user.name, message, request.user.id],
    );
    const comment = await one(
      `
      SELECT id, name, message, created_at AS createdAt
      FROM comments
      WHERE id = ?
    `,
      [result.insertId],
    );
    io.emit("comments:created", comment);
    response.status(201).json(comment);
  }),
);

app.get(
  "/api/staff-shifts",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const hasMonth = request.query.month !== undefined;
    if (
      hasMonth &&
      (typeof request.query.month !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(request.query.month))
    ) {
      response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
      return;
    }
    const month = hasMonth ? request.query.month : "";
    let whereClause = "";
    let parameters = [];
    if (month) {
      if (!["staff", "admin"].includes(request.user.role)) {
        response.status(403).json({
          error: "Chỉ nhân viên hoặc quản trị viên mới có thể xem bảng công.",
        });
        return;
      }
      const [year, monthNumber] = month.split("-").map(Number);
      if (year < 1000 || year > 9998) {
        response.status(400).json({ error: "Tháng cần xem không hợp lệ." });
        return;
      }
      const nextMonth = new Date(Date.UTC(year, monthNumber, 1))
        .toISOString()
        .slice(0, 10);
      whereClause =
        "WHERE staff_shifts.shift_date >= ? AND staff_shifts.shift_date < ?";
      parameters = [`${month}-01`, nextMonth];
      if (request.user.role === "staff") {
        whereClause += " AND staff_shifts.user_id = ?";
        parameters.push(request.user.id);
      }
    } else {
      const today = getVietnamDate();
      whereClause =
        "WHERE staff_shifts.shift_date >= ? AND staff_shifts.shift_date <= ?";
      parameters = [
        getVietnamScheduleStart(today),
        getVietnamRegistrationEnd(today),
      ];
    }
    const shifts = await many(
      `
      SELECT staff_shifts.id, staff_shifts.user_id AS userId,
        users.name AS staffName,
        DATE_FORMAT(staff_shifts.shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(staff_shifts.start_time, '%H:%i') AS startTime,
        TIME_FORMAT(staff_shifts.end_time, '%H:%i') AS endTime,
        staff_shifts.note, staff_shifts.is_approved AS isApproved,
        staff_shifts.is_completed AS isCompleted,
        DATE_FORMAT(staff_shifts.check_in_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkInAt,
        DATE_FORMAT(staff_shifts.check_out_at, '%Y-%m-%dT%H:%i:%s.%fZ') AS checkOutAt,
        IF(staff_shifts.check_in_at IS NOT NULL AND staff_shifts.check_out_at IS NOT NULL,
          TIMESTAMPDIFF(MINUTE, staff_shifts.check_in_at, staff_shifts.check_out_at), NULL)
          AS workedMinutes,
        ${
          month
            ? `users.role AS staffRole,
        staff_shifts.overtime_minutes AS overtimeMinutes,
        staff_shifts.completed_at AS completedAt,`
            : ""
        }
        staff_shifts.created_at AS createdAt
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      ${whereClause}
      ORDER BY staff_shifts.shift_date, staff_shifts.start_time, staff_shifts.id
      ${month ? "" : "LIMIT 200"}
    `,
      parameters,
    );
    response.json(shifts);
  }),
);

app.get(
  "/api/admin/staff-shift-history",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const history = await many(`
      SELECT id, shift_id AS shiftId, actor_name AS actorName,
        staff_name AS staffName, action,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime,
        created_at AS createdAt
      FROM staff_shift_history
      ORDER BY created_at DESC, id DESC
      LIMIT 200
    `);
    response.json(history.map((item) => ({ ...item, id: Number(item.id) })));
  }),
);

app.post(
  "/api/staff-shifts",
  chatWriteLimiter,
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftDate =
      typeof request.body?.shiftDate === "string" ? request.body.shiftDate : "";
    const startTime =
      typeof request.body?.startTime === "string" ? request.body.startTime : "";
    const endTime =
      typeof request.body?.endTime === "string" ? request.body.endTime : "";
    const note =
      typeof request.body?.note === "string" ? request.body.note.trim() : "";
    const parsedDate = new Date(`${shiftDate}T00:00:00.000Z`);
    const allowedShiftTimes = new Map([
      ["07:00", "12:00"],
      ["12:00", "17:00"],
      ["17:00", "22:00"],
    ]);

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate) ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== shiftDate
    ) {
      response
        .status(400)
        .json({ error: "Vui lòng chọn ngày đăng ký hợp lệ." });
      return;
    }
    if (allowedShiftTimes.get(startTime) !== endTime) {
      response.status(400).json({ error: "Ca làm đã chọn không hợp lệ." });
      return;
    }
    const today = getVietnamDate();
    if (shiftDate < today || shiftDate > getVietnamRegistrationEnd(today)) {
      response.status(400).json({
        error: "Chỉ có thể đăng ký ca trong 7 ngày tới.",
      });
      return;
    }
    if (shiftDate === today && getVietnamDateTime().slice(11, 16) >= endTime) {
      response.status(400).json({ error: "Ca làm này đã kết thúc." });
      return;
    }
    if (note.length > 300) {
      response.status(400).json({ error: "Ghi chú tối đa 300 ký tự." });
      return;
    }

    const connection = await database.getConnection();
    const lockName = `staff-shift:${shiftDate}:${startTime}`;
    let hasLock = false;
    let transactionStarted = false;
    try {
      const [lockRows] = await connection.execute(
        "SELECT GET_LOCK(?, 5) AS acquired",
        [lockName],
      );
      hasLock = Number(lockRows[0]?.acquired) === 1;
      if (!hasLock) {
        response.status(503).json({
          error: "Không thể đăng ký ca ngay lúc này. Vui lòng thử lại.",
        });
        return;
      }

      await connection.beginTransaction();
      transactionStarted = true;
      const [registeredShifts] = await connection.execute(
        `
        SELECT id, user_id AS userId
        FROM staff_shifts
        WHERE shift_date = ? AND start_time = ? AND end_time = ?
      `,
        [shiftDate, startTime, endTime],
      );
      if (registeredShifts.length >= 2) {
        response
          .status(409)
          .json({ error: "Ca này đã đủ 2 nhân viên đăng ký." });
        return;
      }
      if (
        registeredShifts.some(
          (shift) => String(shift.userId) === String(request.user.id),
        )
      ) {
        response.status(409).json({ error: "Bạn đã đăng ký ca này rồi." });
        return;
      }

      const [result] = await connection.execute(
        `
        INSERT INTO staff_shifts (user_id, shift_date, start_time, end_time, note)
        VALUES (?, ?, ?, ?, ?)
      `,
        [request.user.id, shiftDate, startTime, endTime, note],
      );
      const [rows] = await connection.execute(
        `
        SELECT staff_shifts.id, staff_shifts.user_id AS userId,
          users.name AS staffName,
          DATE_FORMAT(staff_shifts.shift_date, '%Y-%m-%d') AS shiftDate,
          TIME_FORMAT(staff_shifts.start_time, '%H:%i') AS startTime,
          TIME_FORMAT(staff_shifts.end_time, '%H:%i') AS endTime,
          staff_shifts.note, staff_shifts.is_approved AS isApproved,
          staff_shifts.is_completed AS isCompleted,
          staff_shifts.overtime_minutes AS overtimeMinutes,
          staff_shifts.completed_at AS completedAt,
          staff_shifts.created_at AS createdAt
        FROM staff_shifts
        JOIN users ON users.id = staff_shifts.user_id
        WHERE staff_shifts.id = ?
      `,
        [result.insertId],
      );
      const shift = rows[0];
      await connection.execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_name, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, 'registered', ?, ?, ?)
      `,
        [
          result.insertId,
          request.user.name,
          shift.staffName,
          shiftDate,
          startTime,
          endTime,
        ],
      );
      await connection.commit();
      transactionStarted = false;

      io.emit("staff-shift:created", shift);
      io.to("staff-shift:admins").emit("staff-shift:notification", {
        actorId: request.user.id,
        message: `${shift.staffName} vừa đăng ký ca ${shift.startTime}–${shift.endTime} ngày ${shift.shiftDate}.`,
      });
      io.emit("staff-shift:history-updated");
      response.status(201).json(shift);
    } catch (error) {
      if (transactionStarted) {
        await connection.rollback();
        transactionStarted = false;
      }
      throw error;
    } finally {
      try {
        if (transactionStarted) await connection.rollback();
        if (hasLock) {
          await connection.execute("SELECT RELEASE_LOCK(?)", [lockName]);
        }
      } finally {
        connection.release();
      }
    }
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/approval",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }

    const shift = await one(
      `
      SELECT staff_shifts.id AS id,
        staff_shifts.user_id AS userId,
        staff_shifts.is_approved AS isApproved,
        staff_shifts.check_in_at AS checkInAt,
        staff_shifts.check_out_at AS checkOutAt,
        users.name AS staffName,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      WHERE staff_shifts.id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (shift.isApproved) {
      response.json({ id: shiftId, isApproved: true });
      return;
    }
    if (shift.checkInAt || shift.checkOutAt) {
      response.status(409).json({
        error: "Không thể xác nhận lịch sau khi ca đã có dữ liệu chấm công.",
      });
      return;
    }

    const connection = await database.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;
      const [result] = await connection.execute(
        `
        UPDATE staff_shifts
        SET is_approved = TRUE
        WHERE id = ? AND is_approved = FALSE
          AND check_in_at IS NULL AND check_out_at IS NULL
      `,
        [shiftId],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        transactionStarted = false;
        response
          .status(409)
          .json({ error: "Lịch ca vừa được cập nhật. Hãy tải lại trang." });
        return;
      }

      await connection.commit();
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) await connection.rollback();
      console.error("Staff shift approval transaction failed", {
        shiftId,
        userId: request.user.id,
        code: error.code,
        errno: error.errno,
        sqlMessage: error.sqlMessage,
        message: error.message,
      });
      throw error;
    } finally {
      connection.release();
    }

    try {
      await execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_name, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, 'approved', ?, ?, ?)
      `,
        [
          shiftId,
          request.user.name,
          shift.staffName,
          shift.shiftDate,
          shift.startTime,
          shift.endTime,
        ],
      );
    } catch (historyError) {
      console.error("Staff shift approval history failed", {
        shiftId,
        userId: request.user.id,
        code: historyError.code,
        errno: historyError.errno,
        sqlMessage: historyError.sqlMessage,
        message: historyError.message,
      });
    }

    io.emit("staff-shift:approval-updated", { id: shiftId, isApproved: true });
    const approvalMessage = `Ca ${shift.startTime}–${shift.endTime} ngày ${shift.shiftDate} của ${shift.staffName} đã được xác nhận.`;
    io.to(`staff-shift:user:${shift.userId}`).emit("staff-shift:notification", {
      actorId: request.user.id,
      message: approvalMessage,
    });
    io.to("staff-shift:admins").emit("staff-shift:notification", {
      actorId: request.user.id,
      message: approvalMessage,
    });
    io.emit("staff-shift:history-updated");
    response.json({ id: shiftId, isApproved: true });
  }),
);

app.post(
  "/api/staff-shifts/:shiftId/check-in",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (String(shift.userId) !== String(request.user.id)) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể chấm công cho ca của mình." });
      return;
    }
    if (!shift.isApproved) {
      response
        .status(409)
        .json({ error: "Lịch ca cần được quản lý xác nhận trước." });
      return;
    }
    if (shift.shiftDate !== getVietnamDate()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-in trong ngày của ca." });
      return;
    }
    if (`${shift.shiftDate}T${shift.startTime}` > getVietnamDateTime()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-in từ giờ bắt đầu ca." });
      return;
    }
    if (`${shift.shiftDate}T${shift.endTime}` <= getVietnamDateTime()) {
      response
        .status(400)
        .json({ error: "Ca làm đã kết thúc, không thể check-in." });
      return;
    }
    if (shift.checkInAt) {
      response.status(409).json({ error: "Ca này đã được check-in." });
      return;
    }

    const result = await execute(
      `
      UPDATE staff_shifts
      SET check_in_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND check_in_at IS NULL
    `,
      [shiftId],
    );
    if (result.affectedRows !== 1) {
      response
        .status(409)
        .json({ error: "Ca này vừa được check-in ở nơi khác." });
      return;
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.post(
  "/api/staff-shifts/:shiftId/check-out",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (String(shift.userId) !== String(request.user.id)) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể chấm công cho ca của mình." });
      return;
    }
    if (!shift.isApproved) {
      response
        .status(409)
        .json({ error: "Lịch ca cần được quản lý xác nhận trước." });
      return;
    }
    if (!shift.checkInAt) {
      response.status(409).json({ error: "Cần check-in trước khi check-out." });
      return;
    }
    if (shift.checkOutAt) {
      response.status(409).json({ error: "Ca này đã được check-out." });
      return;
    }
    if (shift.shiftDate !== getVietnamDate()) {
      response
        .status(400)
        .json({ error: "Chỉ có thể check-out trong ngày của ca." });
      return;
    }

    const result = await execute(
      `
      UPDATE staff_shifts
      SET check_out_at = UTC_TIMESTAMP(3)
      WHERE id = ? AND check_in_at IS NOT NULL AND check_out_at IS NULL
        AND check_in_at < UTC_TIMESTAMP(3)
    `,
      [shiftId],
    );
    if (result.affectedRows !== 1) {
      response.status(409).json({ error: "Không thể check-out ca này." });
      return;
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/attendance",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    const checkInValue = request.body?.checkInAt;
    const checkOutValue = request.body?.checkOutAt;
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }
    if (
      !(
        (checkInValue === null && checkOutValue === null) ||
        (typeof checkInValue === "string" && typeof checkOutValue === "string")
      )
    ) {
      response.status(400).json({
        error: "Cần nhập cả thời điểm check-in và check-out, hoặc xóa cả hai.",
      });
      return;
    }
    const shift = await getStaffAttendance(shiftId);
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }

    let checkIn = null;
    let checkOut = null;
    if (checkInValue !== null) {
      checkIn = new Date(checkInValue);
      checkOut = new Date(checkOutValue);
      const now = new Date();
      if (
        !Number.isFinite(checkIn.getTime()) ||
        !Number.isFinite(checkOut.getTime())
      ) {
        response
          .status(400)
          .json({ error: "Thời gian chấm công không hợp lệ." });
        return;
      }
      if (
        getVietnamDate(checkIn) !== shift.shiftDate ||
        getVietnamDate(checkOut) !== shift.shiftDate ||
        checkOut <= checkIn ||
        checkOut > now ||
        checkIn > now ||
        checkOut.getTime() - checkIn.getTime() > 24 * 60 * 60 * 1000
      ) {
        response.status(400).json({
          error:
            "Giờ chấm công phải cùng ngày ca, checkout sau check-in và không ở tương lai.",
        });
        return;
      }
    }

    await execute(
      `
      UPDATE staff_shifts
      SET check_in_at = ?, check_out_at = ?,
        is_completed = IF(? IS NULL OR ? IS NULL, FALSE, is_completed),
        overtime_minutes = IF(? IS NULL OR ? IS NULL, 0, overtime_minutes),
        completed_at = IF(? IS NULL OR ? IS NULL, NULL, completed_at)
      WHERE id = ?
    `,
      [
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        checkIn ? toUtcSqlDateTime(checkIn) : null,
        checkOut ? toUtcSqlDateTime(checkOut) : null,
        shiftId,
      ],
    );
    const updatedShift = await getStaffAttendance(shiftId);
    io.emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.patch(
  "/api/staff-shifts/:shiftId/completion",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    const completed = request.body?.completed;
    if (
      !Number.isSafeInteger(shiftId) ||
      shiftId < 1 ||
      typeof completed !== "boolean"
    ) {
      response
        .status(400)
        .json({ error: "Thông tin xác nhận ca không hợp lệ." });
      return;
    }
    const shift = await one(
      `
      SELECT check_in_at AS checkInAt, check_out_at AS checkOutAt
      FROM staff_shifts
      WHERE id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (completed) {
      if (!shift.checkInAt || !shift.checkOutAt) {
        response.status(409).json({
          error: "Cần có check-in và check-out trước khi xác nhận ca.",
        });
        return;
      }
    }
    const result = await execute(
      `
      UPDATE staff_shifts
      SET is_completed = ?,
        completed_at = IF(?, CURRENT_TIMESTAMP, NULL)
      WHERE id = ?
    `,
      [completed, completed, shiftId],
    );
    if (result.affectedRows !== 1) {
      const existingShift = await one(
        "SELECT id FROM staff_shifts WHERE id = ?",
        [shiftId],
      );
      if (!existingShift) {
        response.status(404).json({ error: "Không tìm thấy ca làm này." });
        return;
      }
    }
    const updatedShift = await getStaffAttendance(shiftId);
    io.emit("staff-shift:attendance-updated", updatedShift);
    response.json(updatedShift);
  }),
);

app.get(
  "/api/blog",
  asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const articles = await many(`
      SELECT blog_posts.id, blog_posts.title,
        COALESCE(NULLIF(blog_posts.excerpt, ''),
          CONCAT(LEFT(blog_posts.content, 260), '…')) AS excerpt,
        users.name AS authorName, blog_posts.created_at AS createdAt
      FROM blog_posts
      JOIN users ON users.id = blog_posts.user_id
      ORDER BY blog_posts.created_at DESC, blog_posts.id DESC
      LIMIT 50
    `);
    response.json(articles);
  }),
);

app.get(
  "/api/blog/:blogId",
  asyncRoute(async (request, response) => {
    const blogId = Number(request.params.blogId);
    if (!Number.isSafeInteger(blogId) || blogId < 1) {
      response.status(400).json({ error: "Bài viết không hợp lệ." });
      return;
    }
    response.setHeader("Cache-Control", "no-store");
    const article = await one(
      `
      SELECT blog_posts.id, blog_posts.title, blog_posts.excerpt,
        blog_posts.content, users.name AS authorName,
        blog_posts.created_at AS createdAt
      FROM blog_posts
      JOIN users ON users.id = blog_posts.user_id
      WHERE blog_posts.id = ?
    `,
      [blogId],
    );
    if (!article) {
      response.status(404).json({ error: "Không tìm thấy bài viết." });
      return;
    }
    response.json(article);
  }),
);

app.post(
  "/api/blog",
  chatWriteLimiter,
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const title =
      typeof request.body?.title === "string" ? request.body.title.trim() : "";
    const excerpt =
      typeof request.body?.excerpt === "string"
        ? request.body.excerpt.trim()
        : "";
    const content =
      typeof request.body?.content === "string"
        ? request.body.content.trim()
        : "";

    if (title.length < 3 || title.length > 160) {
      response
        .status(400)
        .json({ error: "Tiêu đề cần có từ 3 đến 160 ký tự." });
      return;
    }
    if (excerpt.length > 400) {
      response.status(400).json({ error: "Mô tả ngắn tối đa 400 ký tự." });
      return;
    }
    if (content.length < 20 || content.length > 50000) {
      response
        .status(400)
        .json({ error: "Nội dung bài viết cần từ 20 đến 50.000 ký tự." });
      return;
    }

    const result = await execute(
      `
      INSERT INTO blog_posts (user_id, title, excerpt, content)
      VALUES (?, ?, ?, ?)
    `,
      [request.user.id, title, excerpt, content],
    );
    const article = await one(
      `
      SELECT blog_posts.id, blog_posts.title, blog_posts.excerpt,
        blog_posts.content, users.name AS authorName,
        blog_posts.created_at AS createdAt
      FROM blog_posts
      JOIN users ON users.id = blog_posts.user_id
      WHERE blog_posts.id = ?
    `,
      [result.insertId],
    );
    response.status(201).json(article);
  }),
);

app.delete(
  "/api/staff-shifts/:shiftId",
  requireAuth,
  requireStaffOrAdmin,
  asyncRoute(async (request, response) => {
    const shiftId = Number(request.params.shiftId);
    if (!Number.isSafeInteger(shiftId) || shiftId < 1) {
      response.status(400).json({ error: "Ca làm không hợp lệ." });
      return;
    }

    const shift = await one(
      `
      SELECT staff_shifts.id, staff_shifts.user_id AS userId,
        users.name AS staffName,
        DATE_FORMAT(shift_date, '%Y-%m-%d') AS shiftDate,
        TIME_FORMAT(start_time, '%H:%i') AS startTime,
        TIME_FORMAT(end_time, '%H:%i') AS endTime,
        is_completed AS isCompleted,
        check_in_at AS checkInAt, check_out_at AS checkOutAt
      FROM staff_shifts
      JOIN users ON users.id = staff_shifts.user_id
      WHERE staff_shifts.id = ?
    `,
      [shiftId],
    );
    if (!shift) {
      response.status(404).json({ error: "Không tìm thấy ca làm này." });
      return;
    }
    if (shift.isCompleted) {
      response.status(409).json({
        error:
          "Không thể hủy ca đã xác nhận hoàn thành. Hãy bỏ xác nhận trước.",
      });
      return;
    }
    if (shift.checkInAt || shift.checkOutAt) {
      response.status(409).json({
        error: "Không thể hủy ca đã có dữ liệu chấm công.",
      });
      return;
    }
    if (
      request.user.role !== "admin" &&
      String(shift.userId) !== String(request.user.id)
    ) {
      response
        .status(403)
        .json({ error: "Bạn chỉ có thể hủy ca do mình đăng ký." });
      return;
    }
    if (
      request.user.role !== "admin" &&
      `${shift.shiftDate}T${shift.startTime}` <= getVietnamDateTime()
    ) {
      response.status(409).json({
        error:
          "Ca đã bắt đầu nên không thể tự hủy. Vui lòng liên hệ quản trị viên.",
      });
      return;
    }

    const connection = await database.getConnection();
    try {
      await connection.beginTransaction();
      const [result] = await connection.execute(
        "DELETE FROM staff_shifts WHERE id = ?",
        [shiftId],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        response.status(404).json({ error: "Ca làm này đã được hủy." });
        return;
      }
      await connection.execute(
        `
        INSERT INTO staff_shift_history
          (shift_id, actor_name, staff_name, action, shift_date, start_time, end_time)
        VALUES (?, ?, ?, 'cancelled', ?, ?, ?)
      `,
        [
          shiftId,
          request.user.name,
          shift.staffName,
          shift.shiftDate,
          shift.startTime,
          shift.endTime,
        ],
      );
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    io.emit("staff-shift:deleted", { id: shiftId });
    io.emit("staff-shift:history-updated");
    response.status(204).end();
  }),
);

app.get(
  "/api/posts",
  asyncRoute(async (_request, response) => {
    const posts = await many(`
    SELECT id
    FROM posts
    ORDER BY id DESC
    LIMIT 50
  `);
    response.json(await Promise.all(posts.map((post) => getPostById(post.id))));
  }),
);

app.post(
  "/api/posts",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const content =
      typeof request.body?.content === "string"
        ? request.body.content.trim()
        : "";
    if (content.length < 1 || content.length > 2000) {
      response.status(400).json({ error: "Bài viết tối đa 2.000 ký tự." });
      return;
    }
    const result = await execute(
      "INSERT INTO posts (user_id, content) VALUES (?, ?)",
      [request.user.id, content],
    );
    const post = await getPostById(result.insertId);
    io.to("chat").emit("chat:post-created", post);
    response.status(201).json(post);
  }),
);

app.post(
  "/api/posts/:postId/comments",
  chatWriteLimiter,
  requireAuth,
  asyncRoute(async (request, response) => {
    const postId = Number(request.params.postId);
    const post = Number.isSafeInteger(postId)
      ? await one("SELECT id FROM posts WHERE id = ?", [postId])
      : null;
    if (!post) {
      response.status(404).json({ error: "Không tìm thấy bài viết." });
      return;
    }

    const message =
      typeof request.body?.message === "string"
        ? request.body.message.trim()
        : "";
    if (message.length < 1 || message.length > 600) {
      response.status(400).json({ error: "Bình luận tối đa 600 ký tự." });
      return;
    }

    const result = await execute(
      `
      INSERT INTO comments (name, message, user_id, post_id)
      VALUES (?, ?, ?, ?)
    `,
      [request.user.name, message, request.user.id, postId],
    );
    const comment = await one(
      `
      SELECT comments.id, comments.message, comments.created_at AS createdAt,
        users.id AS userId, users.name AS authorName, users.role AS authorRole
      FROM comments
      JOIN users ON users.id = comments.user_id
      WHERE comments.id = ?
    `,
      [result.insertId],
    );
    const publicComment = {
      id: comment.id,
      message: comment.message,
      createdAt: comment.createdAt,
      author: {
        id: comment.userId,
        name: comment.authorName,
        role: comment.authorRole,
      },
    };
    io.to("chat").emit("chat:comment-created", {
      postId,
      comment: publicComment,
    });
    response.status(201).json(publicComment);
  }),
);

app.delete(
  "/api/posts/:postId",
  requireAuth,
  asyncRoute(async (request, response) => {
    const postId = Number(request.params.postId);
    const post = Number.isSafeInteger(postId)
      ? await one("SELECT user_id AS userId FROM posts WHERE id = ?", [postId])
      : null;
    if (!post) {
      response.status(404).json({ error: "Không tìm thấy bài viết." });
      return;
    }
    if (request.user.role !== "admin" && post.userId !== request.user.id) {
      response
        .status(403)
        .json({ error: "Bạn không có quyền xóa bài viết này." });
      return;
    }
    await execute("DELETE FROM posts WHERE id = ?", [postId]);
    io.to("chat").emit("chat:post-deleted", { postId });
    response.status(204).end();
  }),
);

app.get(
  "/api/admin/website/health",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    const databaseCheckStartedAt = Date.now();
    let databaseStatus = "ok";
    try {
      await one("SELECT 1 AS result");
    } catch (error) {
      databaseStatus = "unavailable";
      console.error("Website health database check failed:", error);
    }

    response.setHeader("Cache-Control", "no-store");
    response.json({
      status: databaseStatus === "ok" ? "healthy" : "degraded",
      checkedAt: new Date().toISOString(),
      api: {
        status: "ok",
        uptimeSeconds: Math.floor(process.uptime()),
      },
      database: {
        status: databaseStatus,
        responseTimeMs: Date.now() - databaseCheckStartedAt,
      },
    });
  }),
);

app.get(
  "/api/admin/website/seo",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const siteUrl = getPublicSiteUrl(request);
    const siteUrlConfigured = Boolean(process.env.SITE_URL?.trim());
    let validSiteUrl = false;
    let usesHttps = false;
    try {
      const parsedSiteUrl = new URL(siteUrl);
      validSiteUrl = ["http:", "https:"].includes(parsedSiteUrl.protocol);
      usesHttps = parsedSiteUrl.protocol === "https:";
    } catch {
      validSiteUrl = false;
    }

    const sitemapPaths = await getSitemapPaths();
    response.setHeader("Cache-Control", "no-store");
    response.json({
      siteUrl,
      indexableUrlCount: sitemapPaths.length,
      checks: [
        {
          id: "site-url",
          label: "Domain website chính thức",
          status:
            siteUrlConfigured && validSiteUrl && usesHttps ? "ok" : "warning",
          detail: !siteUrlConfigured
            ? "SITE_URL chưa được cấu hình; sitemap đang lấy domain từ request hiện tại."
            : !validSiteUrl
              ? "SITE_URL không phải URL HTTP/HTTPS hợp lệ."
              : usesHttps
                ? "Domain chính thức đã cấu hình HTTPS."
                : "SITE_URL đang dùng HTTP; website triển khai nên dùng HTTPS.",
        },
        {
          id: "sitemap",
          label: "Sitemap XML",
          status: "ok",
          detail: `Sitemap được tạo tự động, hiện có ${sitemapPaths.length} URL công khai.`,
          href: "/sitemap.xml",
        },
        {
          id: "robots",
          label: "Robots.txt",
          status: "ok",
          detail:
            "robots.txt cho phép crawler truy cập và khai báo đường dẫn sitemap.",
          href: "/robots.txt",
        },
        {
          id: "metadata",
          label: "Title và meta description",
          status: "warning",
          detail:
            "Trang chủ và trang món có metadata; các trang nội dung khác nên được bổ sung metadata riêng.",
        },
      ],
    });
  }),
);

app.get(
  "/api/admin/analytics/page-views",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const days =
      request.query.days === undefined ? 30 : Number(request.query.days);
    if (![7, 30, 90].includes(days)) {
      response
        .status(400)
        .json({ error: "Khoảng thời gian cần là 7, 30 hoặc 90 ngày." });
      return;
    }

    const endDate = getVietnamDate();
    const startDate = shiftVietnamDate(endDate, -(days - 1));
    const [dailyRows, pageRows] = await Promise.all([
      many(
        `
        SELECT DATE_FORMAT(view_date, '%Y-%m-%d') AS viewDate, SUM(views) AS views
        FROM site_page_views
        WHERE view_date BETWEEN ? AND ?
        GROUP BY view_date
        ORDER BY view_date
      `,
        [startDate, endDate],
      ),
      many(
        `
        SELECT path, SUM(views) AS views
        FROM site_page_views
        WHERE view_date BETWEEN ? AND ?
        GROUP BY path
        ORDER BY views DESC, path
        LIMIT 10
      `,
        [startDate, endDate],
      ),
    ]);

    const viewsByDate = new Map(
      dailyRows.map(({ viewDate, views }) => [viewDate, Number(views)]),
    );
    const dailyViews = Array.from({ length: days }, (_, index) => {
      const viewDate = shiftVietnamDate(startDate, index);
      return { date: viewDate, views: viewsByDate.get(viewDate) ?? 0 };
    });

    response.setHeader("Cache-Control", "no-store");
    response.json({
      days,
      startDate,
      endDate,
      totalViews: dailyViews.reduce((total, item) => total + item.views, 0),
      todayViews: viewsByDate.get(endDate) ?? 0,
      dailyViews,
      popularPages: pageRows.map(({ path, views }) => ({
        path,
        views: Number(views),
      })),
    });
  }),
);

app.get(
  "/api/admin/users",
  requireAuth,
  requireAdmin,
  asyncRoute(async (_request, response) => {
    response.setHeader("Cache-Control", "no-store");
    const users = await many(`
      SELECT id, name, email, role, created_at AS createdAt
      FROM users
      ORDER BY id DESC
    `);
    response.json(users);
  }),
);

app.post(
  "/api/admin/staff",
  requireAuth,
  requireAdmin,
  registrationLimiter,
  asyncRoute(async (request, response) => {
    const name =
      typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const email =
      typeof request.body?.email === "string"
        ? request.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof request.body?.password === "string" ? request.body.password : "";

    if (name.length < 2 || name.length > 60) {
      response.status(400).json({ error: "Tên cần có từ 2 đến 60 ký tự." });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      response.status(400).json({ error: "Vui lòng nhập email hợp lệ." });
      return;
    }
    if (password.length < 10 || password.length > 128) {
      response
        .status(400)
        .json({ error: "Mật khẩu cần có từ 10 đến 128 ký tự." });
      return;
    }

    const passwordHash = await hashPassword(password);
    let result;
    try {
      result = await execute(
        `
        INSERT INTO users (name, email, role, password_hash)
        VALUES (?, ?, 'staff', ?)
      `,
        [name, email, passwordHash],
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        response.status(409).json({ error: "Email này đã được đăng ký." });
        return;
      }
      throw error;
    }

    response.setHeader("Cache-Control", "no-store");
    const staff = await one(
      `
      SELECT id, name, email, role, created_at AS createdAt
      FROM users
      WHERE id = ?
    `,
      [result.insertId],
    );
    response.status(201).json(staff);
  }),
);

app.delete(
  "/api/admin/comments/:commentId",
  requireAuth,
  requireAdmin,
  asyncRoute(async (request, response) => {
    const commentId = Number(request.params.commentId);
    const comment = Number.isSafeInteger(commentId)
      ? await one("SELECT id, post_id AS postId FROM comments WHERE id = ?", [
          commentId,
        ])
      : null;
    if (!comment) {
      response.status(404).json({ error: "Không tìm thấy bình luận." });
      return;
    }
    await execute("DELETE FROM comments WHERE id = ?", [commentId]);
    if (comment.postId !== null) {
      io.to("chat").emit("chat:comment-deleted", {
        postId: comment.postId,
        commentId,
      });
    }
    response.status(204).end();
  }),
);

function parseTrustProxy(value) {
  const normalized = String(value).trim();
  if (normalized === "true") return true;
  if (normalized === "false" || normalized === "") return false;
  if (/^\d+$/.test(normalized)) return Number(normalized);
  return normalized.split(",").map((entry) => entry.trim());
}

function getPublicSiteUrl(request) {
  const configuredSiteUrl = process.env.SITE_URL?.trim().replace(/\/+$/, "");
  if (configuredSiteUrl) return configuredSiteUrl;

  // Chỉ đọc X-Forwarded-Host khi request đến từ proxy đáng tin cậy, để người
  // ngoài không giả mạo được tên miền trong sitemap/robots.txt.
  const fromTrustedProxy = request.app.get("trust proxy fn")(
    request.socket.remoteAddress,
    0,
  );
  const forwardedHost = fromTrustedProxy
    ? request.get("x-forwarded-host")?.split(",")[0].trim()
    : "";
  return `${request.protocol}://${forwardedHost || request.get("host")}`;
}

async function getSitemapPaths() {
  const [items, blogPosts] = await Promise.all([
    many("SELECT id, name, category FROM menu_items ORDER BY sort_order, id"),
    many("SELECT id FROM blog_posts ORDER BY created_at DESC, id DESC"),
  ]);
  return [
    "/",
    "/story",
    "/space",
    "/menu",
    "/shop",
    "/chinh-sach",
    "/blog",
    "/visit",
    ...items.map((item) => getMenuItemPath(item)),
    ...EDITORIAL_ARTICLES.map((article) => `/blog/${article.slug}`),
    ...blogPosts.map((post) => `/blog/${post.id}`),
  ];
}

app.get(
  "/sitemap.xml",
  asyncRoute(async (request, response) => {
    const siteUrl = getPublicSiteUrl(request);
    const paths = await getSitemapPaths();
    const escapeXml = (value) =>
      value.replace(
        /[<>&'"]/g,
        (character) =>
          ({
            "<": "&lt;",
            ">": "&gt;",
            "&": "&amp;",
            "'": "&apos;",
            '"': "&quot;",
          })[character],
      );

    response.setHeader("Cache-Control", "public, max-age=3600");
    response
      .type("application/xml")
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n` +
          `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">` +
          paths
            .map(
              (path) =>
                `<url><loc>${escapeXml(`${siteUrl}${path}`)}</loc></url>`,
            )
            .join("") +
          `</urlset>`,
      );
  }),
);

app.get("/robots.txt", (request, response) => {
  const siteUrl = getPublicSiteUrl(request);
  response
    .type("text/plain")
    .send(`User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n`);
});

app.use("/api", (_request, response) => {
  response.status(404).json({ error: "Không tìm thấy API này." });
});

if (isProduction) {
  // File trong dist/assets có mã hash trong tên, nên có thể cache rất lâu.
  app.use(
    "/assets",
    express.static(resolve(distDirectory, "assets"), {
      immutable: true,
      maxAge: "1y",
    }),
  );
  // File build cũ đã bị xoá: trả 404 thay vì index.html để trình duyệt
  // không cache nhầm trang HTML thành file JavaScript/CSS.
  app.use("/assets", (_request, response) => {
    response.status(404).end();
  });
  app.use(
    express.static(distDirectory, {
      index: false,
      maxAge: "1h",
    }),
  );
  app.get("*", (_request, response) => {
    // index.html luôn được kiểm tra lại để người dùng nhận bản build mới ngay.
    response.setHeader("Cache-Control", "no-cache");
    response.sendFile(indexFile);
  });
}

app.use((error, _request, response, _next) => {
  if (error instanceof SyntaxError && "body" in error) {
    response.status(400).json({ error: "Nội dung JSON không hợp lệ." });
    return;
  }

  if (error.status === 413) {
    response.status(413).json({ error: "Nội dung gửi lên vượt quá giới hạn." });
    return;
  }

  console.error(error);
  response.status(500).json({ error: "Máy chủ gặp lỗi khi xử lý yêu cầu." });
});

const server = httpServer.listen(port, () => {
  console.log(`Mộc Nhiên API đang chạy tại http://localhost:${port}`);
});

function shutdown() {
  io.close(() => {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
