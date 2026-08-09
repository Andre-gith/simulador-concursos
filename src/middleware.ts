import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { adminAccessDecision } from "@/lib/admin-access";

const sessionCookieName =
  process.env.NODE_ENV === "production"
    ? "__Secure-authjs.session-token"
    : "authjs.session-token";

const authSecret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;

async function getValidatedSession(request: NextRequest) {
  if (!authSecret) return null;

  const token = await getToken({
    req: request,
    secret: authSecret,
    cookieName: sessionCookieName,
    secureCookie: request.nextUrl.protocol === "https:",
  });

  if (!token) return null;

  return {
    user: {
      id: token.userId as string | undefined,
      role: token.role as "USER" | "ADMIN" | undefined,
    },
  };
}

export default async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const session = await getValidatedSession(request);

  if (
    [
      "/login",
      "/registro",
      "/register",
      "/forgot-password",
      "/reset-password",
    ].includes(pathname)
  ) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin")) {
    const decision = adminAccessDecision(session);

    if (!decision.allowed) {
      if (decision.redirectTo === "/login") {
        const loginUrl = new URL("/login", request.url);
        loginUrl.searchParams.set(
          "callbackUrl",
          `${pathname}${search}`,
        );

        return NextResponse.redirect(loginUrl);
      }

      return NextResponse.redirect(
        new URL(decision.redirectTo, request.url),
      );
    }

    return NextResponse.next();
  }

  if (!session?.user?.id) {
    const loginUrl = new URL("/login", request.url);

    loginUrl.searchParams.set(
      "callbackUrl",
      `${pathname}${search}`,
    );

    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};