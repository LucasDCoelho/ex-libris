import { GeminiBusyError, readBooks } from "@/lib/gemini";
import { matchDetection } from "@/lib/match";
import { getContext, HttpError, withAuth } from "@/lib/auth";

export const maxDuration = 60;

/** Foto de capa, verso, ficha catalográfica ou estante → livros encontrados. */
export const POST = withAuth(async (req: Request) => {
  const ctx = await getContext(req);
  const form = await req.formData();
  const file = form.get("image");
  if (!(file instanceof File)) throw new HttpError(400, "Envie a foto no campo 'image'.");
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    const { books, model } = await readBooks(buf, file.type || "image/jpeg", { deadlineMs: 38_000 });
    // Várias lombadas: busca em paralelo (em grupos de 4 pra não martelar as APIs)
    const results = [];
    for (let i = 0; i < books.length; i += 4) {
      results.push(...(await Promise.all(books.slice(i, i + 4).map((d) => matchDetection(d, ctx.ws.id)))));
    }
    return Response.json({ results, model });
  } catch (e) {
    if (e instanceof GeminiBusyError) return Response.json({ error: e.message, busy: true }, { status: 503, headers: { "Retry-After": "4" } });
    throw e;
  }
});
