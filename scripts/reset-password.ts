/**
 * Emergência: redefine a senha de uma conta direto no banco (ex.: o admin esqueceu a dele).
 * Uso: npm run reset-password -- email@exemplo.com novaSenha
 * Precisa do DATABASE_URL no .env.local (pegue com `vercel env pull .env.local`).
 */
import { one, q } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";

async function main() {
  const [email, password] = process.argv.slice(2);
  if (!email || !password || password.length < 6) {
    console.error("Uso: npm run reset-password -- email@exemplo.com novaSenha (mínimo 6 caracteres)");
    process.exit(1);
  }
  const u = await one<{ id: number; name: string }>("SELECT id, name FROM users WHERE email = $1", [email.trim().toLowerCase()]);
  if (!u) {
    console.error("Nenhuma conta com esse e-mail.");
    process.exit(1);
  }
  await q("UPDATE users SET password_hash = $1 WHERE id = $2", [await hashPassword(password), u.id]);
  await q("DELETE FROM sessions WHERE user_id = $1", [u.id]);
  console.log(`Senha de ${u.name} redefinida. Todos os aparelhos foram desconectados.`);
}

main();
