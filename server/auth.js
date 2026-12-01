import {
  createHash,
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from "node:crypto";
import nodemailer from "nodemailer";
import { promisify } from "node:util";
import { database, execute, one } from "./database.js";

const scrypt = promisify(scryptCallback);
const SESSION_DURATION = 24 * 60 * 60 * 1000;
export const SESSION_COOKIE = "moc_session";

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const derivedKey = await scrypt(password, salt, 64, { N: 16384 });
  return `scrypt$16384$${salt.toString("base64url")}$${derivedKey.toString("base64url")}`;
}

export async function verifyPassword(password, storedHash) {
  const [algorithm, cost, saltValue, keyValue] = storedHash.split("$");
  if (algorithm !== "scrypt" || cost !== "16384" || !saltValue || !keyValue) {
    return false;
  }

  const expectedKey = Buffer.from(keyValue, "base64url");
  const actualKey = await scrypt(
    password,
    Buffer.from(saltValue, "base64url"),
    expectedKey.length,
    { N: 16384 },
  );
  return timingSafeEqual(expectedKey, actualKey);
}

export function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

export function readSessionToken(request) {
  const cookies = request.headers.cookie?.split(";") ?? [];
  for (const cookie of cookies) {
    const separator = cookie.indexOf("=");
    if (separator < 0) continue;
    if (cookie.slice(0, separator).trim() === SESSION_COOKIE) {
      return decodeURIComponent(cookie.slice(separator + 1).trim());
    }
  }
  return null;
}

export async function getSessionUser(token) {
  if (!token) return null;
  return await one(`
    SELECT users.id, users.name, users.email, users.role
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `, [hashSessionToken(token), Date.now()]);
}

export async function createSession(userId) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = Date.now() + SESSION_DURATION;
  await execute(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
    [hashSessionToken(token), userId, expiresAt],
  );
  return { token, expiresAt };
}

export async function requireAuth(request, response, next) {
  try {
    const token = readSessionToken(request);
    const user = await getSessionUser(token);
    if (!user) {
      response.status(401).json({ error: "Vui lòng đăng nhập để tiếp tục." });
      return;
    }
    request.sessionToken = token;
    request.user = user;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== "admin") {
    response.status(403).json({ error: "Chức năng này chỉ dành cho quản trị viên." });
    return;
  }
  next();
}

export function requireStaffOrAdmin(request, response, next) {
  if (!["staff", "admin"].includes(request.user?.role)) {
    response.status(403).json({
      error: "Chức năng này chỉ dành cho nhân viên hoặc quản trị viên.",
    });
    return;
  }
  next();
}

export function sessionCookie(token, expiresAt, secure) {
  const maxAge = Math.max(0, expiresAt - Date.now());
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge / 1000)}${secure ? "; Secure" : ""}`;
}

export function clearSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email && !password) return;
  if (!email || !password || password.length < 14 || password.length > 128) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD must both be set; the password must be 14-128 characters.",
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }

  const existingUser = await one(
    "SELECT id, role FROM users WHERE email = ?",
    [email],
  );
  if (existingUser) {
    if (existingUser.role !== "admin") {
      throw new Error("ADMIN_EMAIL is already assigned to a non-admin account.");
    }
    return;
  }

  const passwordHash = await hashPassword(password);
  await execute(`
    INSERT INTO users (name, email, role, password_hash)
    VALUES (?, ?, 'admin', ?)
  `, ["Quản trị viên", email, passwordHash]);
  console.log("Created the configured administrator account.");
}

const RESET_TOKEN_DURATION = 15 * 60 * 1000; // 15 phút

function hashResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function getPasswordResetMailConfig() {
  const configuredValues = [
    process.env.SMTP_HOST,
    process.env.SMTP_USER,
    process.env.SMTP_PASSWORD,
    process.env.SMTP_FROM,
  ];
  const hasMailConfig = configuredValues.some((value) => value?.trim());
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim() || user;

  if (!hasMailConfig && !isProductionEnvironment()) return null;
  if (!host || !user || !password || !from) {
    throw new Error(
      "Password reset email requires SMTP_HOST, SMTP_USER, and SMTP_PASSWORD; SMTP_FROM is optional.",
    );
  }

  const port = Number(process.env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }

  const secureSetting = process.env.SMTP_SECURE?.toLowerCase();
  if (secureSetting && !["true", "false"].includes(secureSetting)) {
    throw new Error("SMTP_SECURE must be true or false.");
  }

  return {
    from,
    transport: {
      host,
      port,
      secure: secureSetting ? secureSetting === "true" : port === 465,
      auth: { user, pass: password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    },
  };
}

function isProductionEnvironment() {
  return (
    process.env.NODE_ENV === "production" ||
    process.argv.includes("--production")
  );
}

function getPasswordResetUrl(token) {
  const configuredUrl =
    process.env.APP_URL?.trim() ||
    process.env.SITE_URL?.trim() ||
    (!isProductionEnvironment() ? "http://localhost:5173" : "");

  if (!configuredUrl) {
    throw new Error("APP_URL or SITE_URL must be configured for password reset.");
  }

  let resetUrl;
  try {
    resetUrl = new URL("/reset-password", configuredUrl);
  } catch {
    throw new Error("APP_URL or SITE_URL must be a valid absolute URL.");
  }

  if (
    !["http:", "https:"].includes(resetUrl.protocol) ||
    resetUrl.username ||
    resetUrl.password
  ) {
    throw new Error("Password reset URL must be a valid HTTP or HTTPS URL.");
  }
  if (isProductionEnvironment() && resetUrl.protocol !== "https:") {
    throw new Error("Password reset URL must use HTTPS in production.");
  }

  resetUrl.searchParams.set("token", token);
  return resetUrl.toString();
}

async function sendPasswordResetEmail(user, resetLink, mailConfig) {
  if (!mailConfig) {
    console.log(`[DEV] Reset password link for ${user.email}: ${resetLink}`);
    return;
  }

  const transporter = nodemailer.createTransport(mailConfig.transport);
  await transporter.sendMail({
    from: mailConfig.from,
    to: user.email,
    subject: "Đặt lại mật khẩu tài khoản Mộc Nhiên",
    text: [
      `Xin chào ${user.name},`,
      "",
      "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản của bạn.",
      `Mở liên kết sau trong vòng 15 phút: ${resetLink}`,
      "",
      "Nếu bạn không yêu cầu thay đổi mật khẩu, hãy bỏ qua email này.",
    ].join("\n"),
  });
}

export async function requestPasswordReset(email) {
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  if (
    !normalizedEmail ||
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return { ok: true };
  }

  const mailConfig = getPasswordResetMailConfig();
  const now = Date.now();
  await execute(
    "DELETE FROM password_resets WHERE used = 1 OR expires_at <= ?",
    [now],
  );

  const user = await one(
    "SELECT id, email, name FROM users WHERE email = ?",
    [normalizedEmail],
  );
  if (!user) {
    return { ok: true };
  }

  await execute(
    "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
    [user.id],
  );

  const rawToken = randomBytes(32).toString("base64url");
  const tokenHash = hashResetToken(rawToken);
  const expiresAt = now + RESET_TOKEN_DURATION;

  await execute(
    `INSERT INTO password_resets (user_id, token_hash, expires_at, used, created_at)
     VALUES (?, ?, ?, 0, ?)`,
    [user.id, tokenHash, expiresAt, now],
  );

  try {
    await sendPasswordResetEmail(
      user,
      getPasswordResetUrl(rawToken),
      mailConfig,
    );
  } catch (error) {
    await execute(
      "UPDATE password_resets SET used = 1 WHERE token_hash = ?",
      [tokenHash],
    );
    throw error;
  }

  return { ok: true };
}

export async function resetPasswordWithToken(token, newPassword) {
  if (!token || typeof token !== "string") {
    return { error: "Token đặt lại mật khẩu không hợp lệ." };
  }
  if (typeof newPassword !== "string" || newPassword.length < 10 || newPassword.length > 128) {
    return { error: "Mật khẩu mới phải từ 10 đến 128 ký tự." };
  }

  const tokenHash = hashResetToken(token.trim());
  const now = Date.now();
  const connection = await database.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [rows] = await connection.execute(
      `SELECT id, user_id, expires_at, used
       FROM password_resets
       WHERE token_hash = ?
       FOR UPDATE`,
      [tokenHash],
    );
    const record = rows[0];

    if (!record || record.used || record.expires_at <= now) {
      transactionStarted = false;
      await connection.rollback();
      return { error: "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn." };
    }

    const newHash = await hashPassword(newPassword);
    await connection.execute(
      "UPDATE users SET password_hash = ? WHERE id = ?",
      [newHash, record.user_id],
    );
    await connection.execute(
      "UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0",
      [record.user_id],
    );
    await connection.execute(
      "DELETE FROM sessions WHERE user_id = ?",
      [record.user_id],
    );
    await connection.commit();
    transactionStarted = false;
    return { ok: true };
  } catch (error) {
    if (transactionStarted) {
      transactionStarted = false;
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}