import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";

export default withAuth(
  function middleware() {
    return NextResponse.next();
  },
  {
    callbacks: {
      authorized: ({ req, token }) => {
        if (!token) return false;
        const role = (token.role as string | undefined) ?? "TECHNICIAN";
        const { pathname } = req.nextUrl;
        if (pathname.startsWith("/dashboard")) {
          return role === "ADMIN";
        }
        if (pathname.startsWith("/technician")) {
          return role === "TECHNICIAN" || role === "ADMIN";
        }
        return true;
      },
    },
  }
);

export const config = {
  matcher: ["/dashboard/:path*", "/technician/:path*"],
};
