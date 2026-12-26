import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const site = request.headers.get("sec-fetch-site");
    const host = request.headers.get("host");
    const expected = request.nextUrl.protocol + "//" + host;
    if ((site && site !== "same-origin" && site !== "none") ||
        (origin && origin !== expected && origin !== request.nextUrl.origin)) {
      return NextResponse.json({error:"Yêu cầu phải xuất phát từ trang học phần."},{status:403});
    }
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
