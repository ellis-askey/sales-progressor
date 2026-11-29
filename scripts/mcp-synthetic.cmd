@echo off
REM Wrapper so Claude Desktop can start the synthetic MCP server with a
REM guaranteed working directory (the repo root) — so `npx` finds the local
REM `tsx` and the tsconfig path aliases (@/...) resolve. Claude Desktop passes
REM MCP_SYNTHETIC_TOKEN (+ a dummy DATABASE_URL) via its connector `env`.
REM See lib/mcp/README.md. Synthetic, local-only; never deployed.
cd /d "%~dp0.."
call npx tsx "scripts\mcp-synthetic-launch.ts"
