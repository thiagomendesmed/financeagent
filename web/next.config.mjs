import { config } from "dotenv";

// Carrega o .env da raiz do monorepo para o processo do servidor Next.
config({ path: new URL("../.env", import.meta.url) });

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Compila os pacotes do monorepo (TypeScript não transpilado) direto do source.
  // `agent` importa as tools de `mcp_server` in-process — ambos precisam transpilar.
  transpilePackages: ["agent", "mcp_server"],
  // LangChain usa APIs de Node — garante runtime Node nos route handlers.
  serverExternalPackages: ["@langchain/langgraph"],
  // `mcp_server` usa imports estilo NodeNext (extensão `.js` apontando para `.ts`).
  // Ensina o resolver do webpack a tratar `.js` como `.ts`/`.tsx` no source.
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...(config.resolve.extensionAlias ?? {}),
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };
    return config;
  },
};

export default nextConfig;
