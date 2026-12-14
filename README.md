# Ex Libris 📚 — catálogo da sua biblioteca por foto

Tira foto do livro no celular → o app descobre qual edição é → você guarda em qual **estante / prateleira /
caixa** ele está, marca se já leu e pra quem emprestou.

Feito a partir do [Log Pose](https://github.com/LucasDCoelho/op-card-scanner) (o leitor de cartas): mesmas
contas, equipe, convites e estantes configuráveis.

## Como o app acha o livro

1. **Código de barras do verso**: no Chrome do Android, o próprio celular lê o ISBN da foto (sem gastar Gemini).
2. **Capa, lombadas ou ficha catalográfica**: o **Gemini** lê ISBN, título e autor. Uma foto de prateleira lê
   várias lombadas de uma vez.
3. Com o ISBN, o app junta os dados de três fontes grátis: **Google Books**, **Open Library** e **BrasilAPI**
   (que acha quase todo livro brasileiro). Só com título, ele busca e mostra as edições pra você escolher.
4. Nada encontrado? Cadastro à mão com o que foi lido. Livro sem capa ganha uma capa "de tecido" com o título.

Não existe um "baixar todos os livros": cada edição é buscada na hora e fica guardada no banco.

## No ar (Vercel)

| Variável | O que é |
|---|---|
| `DATABASE_URL` | criada sozinha ao ligar o **Neon** em *Storage* |
| `GEMINI_API_KEY` | sua chave do Google AI Studio |
| `GOOGLE_BOOKS_API_KEY` | opcional, mas recomendada: sem chave o Google Books bloqueia rápido (o app usa as outras fontes) |
| `GEMINI_MODEL` | opcional, padrão `gemini-3.5-flash` |

A **primeira conta** criada vira a administradora. As outras pessoas entram por link de convite (aba Equipe).

**No celular:** abra a URL no Chrome → menu ⋮ → *Adicionar à tela inicial*.

## Rodando local

```bash
npm install
cp .env.example .env.local     # ou: vercel env pull .env.local
docker run -d --name el-pg -e POSTGRES_PASSWORD=pw -p 5432:5432 postgres:17
npm run dev
npm test                       # testes de ISBN e títulos
```

As tabelas são criadas sozinhas no primeiro acesso.

## Organização

- `src/lib/books.ts`: busca por ISBN e por título nas três fontes, junta os dados, valida ISBN.
- `src/lib/gemini.ts`: leitura da foto (capa, verso, ficha ou várias lombadas).
- `src/lib/match.ts`: decide entre "achei", "escolha uma edição" e "cadastrar à mão".
- `src/lib/storage.ts`: modelos de estante (uma estante, estante com prateleiras, caixas, casa toda).
- `src/app/livros/[id]`: página do livro (capa em tela cheia, leitura, nota, empréstimo, local).

## Emergência

Esqueceu a senha do admin: `npm run reset-password -- email@exemplo.com novaSenha` (precisa do `DATABASE_URL`).
