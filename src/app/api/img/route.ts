/**
 * Proxy das capas: serve do mesmo domínio do app (o brilho da capa é desenhado num canvas,
 * que só aceita imagem com CORS) e deixa a Vercel guardar em cache.
 * Só aceita os sites de onde vêm as capas.
 */
const ALLOWED = [/^books\.google\.com$/, /^books\.googleusercontent\.com$/, /^covers\.openlibrary\.org$/, /\.archive\.org$/, /^m\.media-amazon\.com$/, /^images-na\.ssl-images-amazon\.com$/];

export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("u") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return new Response("url inválida", { status: 400 });
  }
  if (target.protocol !== "https:" || !ALLOWED.some((r) => r.test(target.hostname))) return new Response("host não permitido", { status: 400 });

  const upstream = await fetch(target, { headers: { Accept: "image/*" }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const type = upstream?.headers.get("content-type") ?? "";
  if (!upstream?.ok || !type.startsWith("image/")) return new Response("imagem indisponível", { status: 502 });
  return new Response(upstream.body, {
    headers: { "Content-Type": type, "Cache-Control": "public, max-age=604800, s-maxage=31536000, immutable" },
  });
}
