import { NextResponse } from "next/server";
import { db, toPublicUser } from "@/lib/db";
import {
  buildSessionCookieOptions,
  checkLoginRateLimit,
  dummyVerifyPassword,
  resetLoginRateLimit,
  signSessionToken,
  verifyPassword,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const rawEmail = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!rawEmail || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ email và mật khẩu." },
        { status: 400 }
      );
    }

    const ip = request.headers.get("x-forwarded-for") || "local";
    const rateKey = `${ip}:${rawEmail}`;
    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Quá nhiều lần đăng nhập sai. Vui lòng thử lại sau ${rate.retryAfterSeconds} giây.`,
        },
        { status: 429 }
      );
    }

    const user = await db.findUserByEmail(rawEmail);

    if (!user) {
      // Constant-time dummy scrypt hash to prevent timing-based email/role enumeration
      dummyVerifyPassword(password);
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    const ok = verifyPassword(password, user.passwordHash);
    if (!ok) {
      return NextResponse.json(
        { error: "Email hoặc mật khẩu không chính xác." },
        { status: 401 }
      );
    }

    // Best-effort update last_login_at / last_seen_at — never block successful login on slow DB write!
    await db.updateUserLogin(user.id).catch((e) => {
      console.warn("[auth/login] Non-blocking updateUserLogin warning:", e?.message || e);
    });
    resetLoginRateLimit(rateKey);

    const token = signSessionToken({
      userId: user.id,
      email: user.email,
      role: user.role,
      mustChangePassword: user.mustChangePassword,
    });

    const res = NextResponse.json({
      user: toPublicUser(user),
      mustChangePassword: user.mustChangePassword,
    });
    res.cookies.set({
      ...buildSessionCookieOptions(),
      value: token,
    });
    return res;
  } catch (err) {
    const errObj = err as { code?: string; message?: string } | null;
    console.error("[auth/login]", errObj?.code || "", errObj?.message || err);
    const isBusy = /ECHECKOUTTIMEOUT|ECHECKOUTFAILED|timeout|too many clients|Connection terminated|ECONNRESET|08006|53300/i.test(
      `${errObj?.code || ""} ${errObj?.message || ""}`
    );
    return NextResponse.json(
      {
        error: isBusy
          ? "Hệ thống đang có nhiều sinh viên truy cập cùng lúc. Vui lòng bấm Đăng nhập lại sau vài giây."
          : "Không thể xử lý đăng nhập lúc này. Vui lòng thử lại.",
        retryable: isBusy,
      },
      { status: isBusy ? 503 : 500, headers: isBusy ? { "Retry-After": "2" } : undefined }
    );
  }
}
