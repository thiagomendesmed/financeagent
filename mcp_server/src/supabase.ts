/**
 * Cliente PostgREST do Supabase.
 *
 * Single-user (MVP): usa a service_role key, que bypassa RLS. Esta key
 * NUNCA deve ser exposta no frontend — só vive aqui, no MCP Server.
 */

/**
 * Lê a configuração do Supabase de forma lazy (sob demanda), não no import.
 * Assim, importar este módulo nunca derruba o processo (ex: quando embutido no
 * Next.js): a validação só acontece quando uma tool é de fato acionada.
 */
function getConfig(): { restBase: string; serviceRoleKey: string } {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error(
      "Configuração ausente: defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env.",
    );
  }
  return { restBase: `${url.replace(/\/$/, "")}/rest/v1`, serviceRoleKey: key };
}

export interface Expense {
  id: string;
  amount: number;
  description: string;
  category: string | null;
  spent_at: string;
  created_at: string;
}

export interface Income {
  id: string;
  amount: number;
  description: string;
  source: string | null;
  received_at: string;
  created_at: string;
}

export interface Budget {
  id: string;
  category: string;
  monthly_limit: number;
  created_at: string;
  updated_at: string;
}

/** Erro de domínio: mensagem segura para repassar ao usuário. */
export class PostgrestError extends Error {}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

interface RequestOptions {
  /** Querystring PostgREST já montada, ex: "category=eq.transporte&limit=10". */
  query?: string;
  /** Corpo (para POST/PATCH). */
  body?: unknown;
  /** Se true, pede ao PostgREST a representação do registro afetado. */
  returnRepresentation?: boolean;
  /** Se true, faz upsert (Prefer: resolution=merge-duplicates) — usa POST. */
  upsert?: boolean;
}

/**
 * Faz uma chamada a uma tabela via PostgREST e devolve o JSON tipado.
 * Centraliza headers, montagem de URL e tratamento de erro.
 */
export async function restRequest<T>(
  table: string,
  method: Method,
  { query, body, returnRepresentation = true, upsert = false }: RequestOptions = {},
): Promise<T> {
  const { restBase, serviceRoleKey } = getConfig();
  const url = `${restBase}/${table}${query ? `?${query}` : ""}`;

  const headers: Record<string, string> = {
    apikey: serviceRoleKey,
    Authorization: `Bearer ${serviceRoleKey}`,
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const prefer: string[] = [];
  if (returnRepresentation) prefer.push("return=representation");
  if (upsert) prefer.push("resolution=merge-duplicates");
  if (prefer.length) headers["Prefer"] = prefer.join(",");

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const err = (await res.json()) as { message?: string; hint?: string };
      if (err?.message) detail = err.message;
    } catch {
      /* mantém o status */
    }
    throw new PostgrestError(`Erro ao acessar o banco (${table}): ${detail}`);
  }

  // DELETE/PATCH/POST com representation retornam array; GET também.
  if (res.status === 204) return [] as unknown as T;
  return (await res.json()) as T;
}

/** Atalho para a tabela `expenses` (mantém compatibilidade com as tools atuais). */
export const expensesRequest = <T = Expense[]>(
  method: Method,
  opts: RequestOptions = {},
): Promise<T> => restRequest<T>("expenses", method, opts);

/** Helpers de querystring PostgREST. */
export const pg = {
  eq: (col: string, val: string | number) => `${col}=eq.${encodeURIComponent(val)}`,
  gte: (col: string, val: string) => `${col}=gte.${encodeURIComponent(val)}`,
  lte: (col: string, val: string) => `${col}=lte.${encodeURIComponent(val)}`,
  /** Busca case-insensitive por substring (ex: description contém "aluguel"). */
  ilike: (col: string, val: string) => `${col}=ilike.*${encodeURIComponent(val)}*`,
};
