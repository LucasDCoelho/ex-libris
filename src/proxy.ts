import { NextResponse, type NextRequest } from "next/server";

/**
 * Sem sessão: páginas vão pro /login e APIs respondem 401.
 * A validação de verdade (sessão no banco, papel na coleção) acontece em cada rota da API.
 */
const SESSION_COOKIE = "el_session";

export function proxy(req: NextRequest) {
  if (req.cookies.get(SESSION_COOKIE)?.value) return NextResponse.next();
  const { pathname, search } = req.nextUrl;
  if (pathname.startsWith("/api/")) return Response.json({ error: "Faça login de novo." }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Livre: login, cadastro, esqueci/redefinir senha, convites, rotas de autenticação, arquivos do Next e estáticos
  matcher: ["/((?!login|cadastro|esqueci|redefinir/|convite/|api/auth/login|api/auth/register|api/auth/reset/|api/invites/|api/img|_next/|.*\\..*).*)"],
};
