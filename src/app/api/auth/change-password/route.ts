import { NextResponse } from "next/server";
import { db, toPublicUser } from "@/lib/db";
import {
  buildSessionCookieOptions,
  getSessionFromCookies,
  hashPassword,
  signSessionToken,
  validateNewPassword,
  verifyPassword,
} from "@/lib/security";

export async function POST(request: Request) {
  try {
    const session = await getSessionFromCookies();
    if (!session) {
      return NextResponse.json({ error: "Vui lòng đăng nhập lại." }, { status: 401 });
    }

    const user = await db.findUserById(session.userId);
    if (!user) {
      return NextResponse.json({ error: "Tài khoản không tồn tại." }, { status: 401 });
    }

    const body = await request.json();
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const confirmPassword = String(body.confirmPassword || "");

    if (!verifyPassword(currentPassword, user.passwordHash)) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác." },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Mật khẩu xác nhận không khớp với mật khẩu mới." },
        { status: 400 }
      );
    }

    const validationError = validateNewPassword(newPassword);
    if (validationError) {
      return NextResponse.json({ error: validationError }, { status: 400 });
    }

    const newHash = hashPassword(newPassword);
    await db.updateUserPassword(user.id, newHash, false);

    const updatedUser = (await db.findUserById(user.id))!;
    const newToken = signSessionToken({
      userId: updatedUser.id,
      email: updatedUser.email,
      role: updatedUser.role,
      mustChangePassword: false,
    });

    const res = NextResponse.json({
      ok: true,
      message: "Đổi mật khẩu thành công! Mật khẩu mới đã được mã hóa an toàn.",
      user: toPublicUser(updatedUser),
    });
    res.cookies.set({
      ...buildSessionCookieOptions(),
      value: newToken,
    });
    return res;
  } catch (err) {
    console.error("[auth/change-password]", err);
    return NextResponse.json(
      { error: "Không thể cập nhật mật khẩu lúc này." },
      { status: 500 }
    );
  }
}
