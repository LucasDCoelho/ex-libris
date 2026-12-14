import assert from "node:assert/strict";
import { isbn13to10, normalizeIsbn, titleScore } from "../src/lib/books";

// ISBN-13 válido, com hífens e espaços
assert.equal(normalizeIsbn("978-85-325-3078-3"), "9788532530783");
// ISBN-10 vira ISBN-13
assert.equal(normalizeIsbn("054792822X"), "9780547928227");
assert.equal(normalizeIsbn("0-547-92822-X"), "9780547928227");
// dígito verificador errado
assert.equal(normalizeIsbn("9788532530784"), null);
assert.equal(normalizeIsbn("12345"), null);
assert.equal(isbn13to10("9780547928227"), "054792822X");
// títulos
assert.ok(titleScore("Harry Potter e a Pedra Filosofal", "Harry Potter e a pedra filosofal") > 0.9);
assert.ok(titleScore("O Alquimista", "Alquimista") >= 0.75);
assert.ok(titleScore("Dom Casmurro", "Memórias Póstumas de Brás Cubas") < 0.2);
console.log("ok: ISBN e títulos");
