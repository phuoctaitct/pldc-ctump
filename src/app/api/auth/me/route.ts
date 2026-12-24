import { NextResponse } from "next/server";
import { db, toPublicUser } from "@/lib/db";
import { getSessionFromCookies } from "@/lib/security";

export async function GET() {
  const session = await getSessionFromCookies();
  if (!session) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  const user = await db.findUserById(session.userId);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  return NextResponse.json({ user: toPublicUser(user) }, { status: 200 });
}
