// Avaliação do agente: 50 perguntas reais → valida contra a fonte da verdade.
// Uso: node scripts/agent-eval.mjs   (requer `pnpm dev:web` rodando na 3000)

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const CONCURRENCY = 4;

const norm = (s) =>
  String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const round2 = (x) => Math.round(x * 100) / 100;

// Extrai todos os valores numéricos de um texto, testando interpretação
// pt-BR (1.809,90) e US (1,809.90) — devolve um Set de floats arredondados.
function extractNums(text) {
  const out = new Set();
  const re = /\d[\d.,]*\d|\d/g;
  let m;
  while ((m = re.exec(text))) {
    const tok = m[0];
    const ptbr = parseFloat(tok.replace(/\./g, "").replace(",", "."));
    if (!Number.isNaN(ptbr)) out.add(round2(ptbr));
    const us = parseFloat(tok.replace(/,/g, ""));
    if (!Number.isNaN(us)) out.add(round2(us));
  }
  return out;
}

const amountMatch = (answer, expect, tol = 0.5) => {
  for (const n of extractNums(answer)) if (Math.abs(n - round2(expect)) <= tol) return true;
  return false;
};

const countMatch = (answer, expect) =>
  new RegExp(`(^|[^\\d])${expect}([^\\d]|$)`).test(answer);

const containsAll = (answer, keywords) => {
  const a = norm(answer);
  return keywords.every((k) => a.includes(norm(k)));
};

async function ask(question) {
  const res = await fetch(`${BASE}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: question }] }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!res.body) throw new Error("sem body");
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let acc = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += dec.decode(value, { stream: true });
  }
  return acc.trim();
}

async function main() {
  // 1) Fonte da verdade
  const truth = await (await fetch(`${BASE}/api/expenses`, { cache: "no-store" })).json();
  const cat = Object.fromEntries(truth.byCategory.map((c) => [norm(c.category), c]));
  const item = (sub) =>
    truth.expenses.find((e) => norm(e.description).includes(norm(sub)));
  const amt = (sub) => Number(item(sub).amount);
  const top = truth.byCategory[0]; // maior total por categoria
  const maxExp = [...truth.expenses].sort((a, b) => Number(b.amount) - Number(a.amount))[0];
  const minExp = [...truth.expenses].sort((a, b) => Number(a.amount) - Number(b.amount))[0];

  const C = (name) => cat[norm(name)];
  const CATS = ["moradia", "transporte", "saúde", "alimentação", "lazer", "educação"];

  const LIST_KW = {
    moradia: ["aluguel", "luz", "internet"],
    transporte: ["ônibus", "uber", "gasolina"],
    "saúde": ["farmácia", "consulta"],
    "alimentação": ["almoç", "mercado", "lanche", "compras"],
    lazer: ["streaming", "cinema"],
    "educação": ["curso"],
  };

  /** @type {{q:string, check:(a:string)=>boolean, expect:string}[]} */
  const Q = [];
  const A = (q, check, expect) => Q.push({ q, check, expect });

  // Total por categoria (2 frases x 6 = 12)
  for (const c of CATS) {
    const t = C(c).total;
    A(`Quanto gastei com ${c}?`, (a) => amountMatch(a, t), `≈ R$ ${t}`);
    A(`Qual o total de despesas de ${c}?`, (a) => amountMatch(a, t), `≈ R$ ${t}`);
  }
  // Total geral (4)
  for (const q of [
    "Quanto gastei no total?",
    "Qual o total das minhas despesas?",
    "Quanto gastei esse mês?",
    "Qual foi meu gasto total em junho?",
  ])
    A(q, (a) => amountMatch(a, truth.total), `≈ R$ ${truth.total}`);

  // Contagem por categoria (6)
  for (const c of CATS)
    A(`Quantas despesas eu tenho na categoria ${c}?`, (a) => countMatch(a, C(c).count), `${C(c).count}`);

  // Listagem por categoria (6)
  for (const c of CATS)
    A(`Liste minhas despesas de ${c}.`, (a) => containsAll(a, LIST_KW[c]), LIST_KW[c].join(", "));

  // Item específico — valor (10)
  for (const [label, sub] of [
    ["a gasolina", "gasolina"],
    ["o aluguel", "aluguel"],
    ["a internet", "internet"],
    ["a conta de luz", "conta de luz"],
    ["a consulta médica", "consulta"],
    ["a farmácia", "farmácia"],
    ["o cinema", "cinema"],
    ["o curso online", "curso"],
    ["a assinatura de streaming", "streaming"],
    ["o lanche da tarde", "lanche"],
  ])
    A(`Quanto custou ${label}?`, (a) => amountMatch(a, amt(sub)), `≈ R$ ${amt(sub)}`);

  // Maior / menor (4)
  A("Qual foi a minha maior despesa?", (a) => containsAll(a, [maxExp.description.split(" ")[0]]), maxExp.description);
  A("Qual foi a minha maior despesa? Quanto foi?", (a) => amountMatch(a, Number(maxExp.amount)), `R$ ${maxExp.amount}`);
  A("Qual a minha menor despesa?", (a) => containsAll(a, [minExp.description.split(" ")[0]]), minExp.description);
  A("Qual a despesa mais barata e quanto custou?", (a) => amountMatch(a, Number(minExp.amount)), `R$ ${minExp.amount}`);

  // Categoria que mais gasta (2)
  A("Em qual categoria eu mais gasto?", (a) => containsAll(a, [top.category]), top.category);
  A("Qual categoria tem o maior total de gastos?", (a) => containsAll(a, [top.category]), top.category);

  // Por data (2)
  A("O que eu gastei no dia 5 de junho?", (a) => containsAll(a, ["consulta", "aluguel"]), "consulta + aluguel");
  A("Quanto gastei no dia 8 de junho?", (a) => amountMatch(a, amt("conta de luz") + amt("internet")), `≈ R$ ${round2(amt("conta de luz") + amt("internet"))}`);

  // Agregações / extras (até 50)
  A("Quanto gastei com transporte e alimentação juntos?", (a) => amountMatch(a, C("transporte").total + C("alimentação").total), `≈ R$ ${round2(C("transporte").total + C("alimentação").total)}`);
  A("Quantas despesas eu tenho no total?", (a) => countMatch(a, truth.count), `${truth.count}`);
  A("Tenho alguma despesa de educação? Qual?", (a) => containsAll(a, ["curso"]), "curso online");
  A("Liste todas as minhas despesas de saúde.", (a) => containsAll(a, ["farmácia", "consulta"]), "farmácia + consulta");

  // Garante exatamente 50
  const questions = Q.slice(0, 50);
  console.log(`Fonte da verdade: ${truth.count} despesas, total R$ ${truth.total}`);
  console.log(`Disparando ${questions.length} perguntas (concorrência ${CONCURRENCY})...\n`);

  const results = new Array(questions.length);
  let idx = 0;
  async function worker() {
    for (;;) {
      const i = idx++;
      if (i >= questions.length) return;
      const { q, check, expect } = questions[i];
      try {
        const answer = await ask(q);
        const ok = check(answer);
        results[i] = { i, q, expect, answer, ok };
        process.stdout.write(`${ok ? "✅" : "❌"} #${String(i + 1).padStart(2, "0")} ${q}\n`);
      } catch (e) {
        results[i] = { i, q, expect, answer: `ERRO: ${e.message}`, ok: false };
        process.stdout.write(`💥 #${String(i + 1).padStart(2, "0")} ${q} (${e.message})\n`);
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  const pass = results.filter((r) => r.ok).length;
  console.log(`\n===== RESULTADO: ${pass}/${questions.length} corretas =====\n`);
  const fails = results.filter((r) => !r.ok);
  if (fails.length) {
    console.log("FALHAS (para inspeção de alucinação):\n");
    for (const f of fails) {
      console.log(`#${f.i + 1} ${f.q}`);
      console.log(`   esperado: ${f.expect}`);
      console.log(`   resposta: ${f.answer.replace(/\s+/g, " ").slice(0, 220)}\n`);
    }
  } else {
    console.log("Nenhuma falha. 🎉");
  }

  // Salva o detalhe completo para auditoria.
  const fs = await import("node:fs");
  fs.writeFileSync(
    new URL("../agent-eval-results.json", import.meta.url),
    JSON.stringify({ truth, results }, null, 2),
  );
  console.log("Detalhe completo salvo em agent-eval-results.json");
}

main().catch((e) => {
  console.error("Falha geral:", e);
  process.exit(1);
});
