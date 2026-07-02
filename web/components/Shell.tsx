"use client";

import { useState } from "react";
import { Chat } from "./Chat";
import { Dashboard } from "./Dashboard";
import { ChatIcon, ChartIcon } from "./icons";

type Tab = "chat" | "dashboard";

export function Shell() {
  const [tab, setTab] = useState<Tab>("chat");

  return (
    <div className="flex h-[100dvh] flex-col bg-neutral-50">
      <nav className="flex items-center gap-1 border-b border-neutral-200/80 bg-white/80 px-3 backdrop-blur supports-[backdrop-filter]:bg-white/60">
        <TabButton active={tab === "chat"} onClick={() => setTab("chat")}>
          <ChatIcon />
          Chat
        </TabButton>
        <TabButton active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
          <ChartIcon />
          Dashboard
        </TabButton>
      </nav>

      {/* Mantém ambos montados para preservar o estado do chat ao trocar de aba. */}
      <div className="min-h-0 flex-1">
        <div className={tab === "chat" ? "h-full" : "hidden"}>
          <Chat />
        </div>
        <div className={tab === "dashboard" ? "h-full" : "hidden"}>
          <Dashboard />
        </div>
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={[
        "relative flex items-center gap-2 px-4 py-3 text-sm transition-colors",
        active
          ? "font-medium text-emerald-700"
          : "text-neutral-400 hover:text-neutral-700",
      ].join(" ")}
    >
      {children}
      <span
        className={[
          "absolute inset-x-3 -bottom-px h-0.5 rounded-full transition-all",
          active ? "bg-emerald-600 opacity-100" : "opacity-0",
        ].join(" ")}
      />
    </button>
  );
}
