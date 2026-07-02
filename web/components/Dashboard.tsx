"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshIcon,
  AlertIcon,
  WalletIcon,
  ListIcon,
  LayersIcon,
  CoinsIcon,
} from "./icons";

interface Expense {
  id: string;
  amount: number | string;
  description: string;
  category: string | null;
  spent_at: string;
  created_at: string;
}

interface CategorySummary {
  category: string;
  count: number;
  total: number;
}

interface Snapshot {
  fetchedAt: string;
  count: number;
  total: number;
  byCategory: CategorySummary[];
  expenses: Expense[];
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

/** Formata "YYYY-MM-DD" como DD/MM/YYYY sem cair em problema de fuso. */
function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("pt-BR");
  } catch {
    return iso;
  }
}

export function Dashboard() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/expenses", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error ?? "Falha ao carregar.");
      setData(json as Snapshot);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erro desconhecido.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const maxCategory = data
    ? Math.max(1, ...data.byCategory.map((c) => c.total))
    : 1;

  return (
    <div className="h-full overflow-y-auto bg-neutral-50">
      <div className="mx-auto w-full max-w-3xl p-4 sm:p-6">
        <header className="mb-6 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-neutral-900">
              Dashboard
            </h2>
            <p className="mt-0.5 text-xs text-neutral-500">
              Dados lidos direto do banco, sem passar pelo LLM — a fonte da
              verdade para comparar com o chat.
            </p>
          </div>
          <button
            onClick={() => void load()}
            disabled={loading}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-neutral-200 bg-white px-3.5 py-2 text-xs font-medium text-neutral-600 shadow-sm transition-all hover:border-neutral-300 hover:text-neutral-900 disabled:opacity-50"
          >
            <RefreshIcon className={loading ? "animate-spin" : ""} />
            {loading ? "Atualizando" : "Atualizar"}
          </button>
        </header>

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertIcon width={16} height={16} />
            {error}
          </div>
        )}

        {data && (
          <>
            {/* Totais */}
            <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat
                label="Total geral"
                value={brl.format(data.total)}
                icon={<CoinsIcon width={16} height={16} />}
                highlight
              />
              <Stat
                label="Lançamentos"
                value={String(data.count)}
                icon={<ListIcon width={16} height={16} />}
              />
              <Stat
                label="Categorias"
                value={String(data.byCategory.length)}
                icon={<LayersIcon width={16} height={16} />}
              />
            </div>

            {/* Por categoria */}
            <section className="mb-6">
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Por categoria
              </h3>
              <div className="space-y-3 rounded-2xl border border-neutral-200/80 bg-white p-4 shadow-sm">
                {data.byCategory.map((c) => (
                  <div key={c.category}>
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2 capitalize text-neutral-700">
                        {c.category}
                        <span className="text-xs text-neutral-400">
                          {c.count}x
                        </span>
                      </span>
                      <span className="font-semibold tabular-nums text-neutral-900">
                        {brl.format(c.total)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-all"
                        style={{ width: `${(c.total / maxCategory) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
                {data.byCategory.length === 0 && (
                  <p className="py-2 text-center text-sm text-neutral-400">
                    Sem categorias ainda.
                  </p>
                )}
              </div>
            </section>

            {/* Tabela completa */}
            <section>
              <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                Todas as despesas ({data.count})
              </h3>
              <div className="overflow-hidden rounded-2xl border border-neutral-200/80 bg-white shadow-sm">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-neutral-100 text-left text-xs text-neutral-400">
                      <th className="px-4 py-3 font-medium">Data</th>
                      <th className="px-4 py-3 font-medium">Descrição</th>
                      <th className="px-4 py-3 font-medium">Categoria</th>
                      <th className="px-4 py-3 text-right font-medium">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.expenses.map((e) => (
                      <tr
                        key={e.id}
                        className="border-t border-neutral-50 transition-colors hover:bg-neutral-50/70"
                      >
                        <td className="whitespace-nowrap px-4 py-3 tabular-nums text-neutral-500">
                          {fmtDate(e.spent_at)}
                        </td>
                        <td className="px-4 py-3 text-neutral-800">
                          {e.description}
                        </td>
                        <td className="px-4 py-3">
                          <span className="rounded-full bg-neutral-100 px-2.5 py-0.5 text-xs capitalize text-neutral-600">
                            {e.category ?? "—"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-neutral-900">
                          {brl.format(Number(e.amount))}
                        </td>
                      </tr>
                    ))}
                    {data.expenses.length === 0 && (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-10 text-center text-sm text-neutral-400"
                        >
                          Nenhuma despesa registrada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <p className="mt-4 text-center text-xs text-neutral-400">
              Atualizado às {fmtTime(data.fetchedAt)}
            </p>
          </>
        )}

        {!data && !error && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Skeleton className="h-[72px]" />
              <Skeleton className="h-[72px]" />
              <Skeleton className="h-[72px]" />
            </div>
            <Skeleton className="h-40" />
            <Skeleton className="h-56" />
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  icon,
  highlight = false,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <div
      className={[
        "rounded-2xl border p-4 shadow-sm transition-shadow hover:shadow-md",
        highlight
          ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white"
          : "border-neutral-200/80 bg-white",
      ].join(" ")}
    >
      <div className="flex items-center gap-1.5 text-xs text-neutral-500">
        <span className={highlight ? "text-emerald-600" : "text-neutral-400"}>
          {icon}
        </span>
        {label}
      </div>
      <div
        className={[
          "mt-2 text-xl font-bold tabular-nums tracking-tight",
          highlight ? "text-emerald-700" : "text-neutral-900",
        ].join(" ")}
      >
        {value}
      </div>
    </div>
  );
}

function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      className={`animate-pulse rounded-2xl border border-neutral-200/80 bg-neutral-100/60 ${className}`}
    />
  );
}
