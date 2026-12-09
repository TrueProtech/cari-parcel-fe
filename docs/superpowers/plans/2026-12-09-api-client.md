# API client Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Env files, dev proxy, full HTTP verbs and Bearer-token auth for the future Node backend.

**Architecture:** `src/api/http.ts` stays the single fetch wrapper; `src/api/live.ts` keeps endpoint calls; Vite proxies `/backend/*` in dev.

**Tech Stack:** Vite 6, TypeScript, fetch.

**Spec:** `docs/superpowers/specs/2026-12-09-api-client-design.md`

## Global Constraints

- No new dependencies.
- Mock stays the default (`VITE_USE_MOCK` not `false`).
- No test runner in the project: verify with `npm run build`, `npm run lint`, and a proxy smoke test.

## Review Focus

- A reload on `/login` or `/super-admin` must still serve the SPA, not hit the proxy.
- 401 during the initial `me()` call must not throw out of AuthProvider.
- FormData bodies must not get a JSON `Content-Type`.

## Task 1: Env files + proxy

Files: `.env.example` (new), `.env.local` (new, gitignored), `vite.config.ts`, `src/vite-env.d.ts`.

- [ ] Write `.env.example` and `.env.local` with `VITE_USE_MOCK`, `VITE_API_BASE`, `VITE_API_TARGET`.
- [ ] `vite.config.ts`: `defineConfig(({ mode }) => ...)`, `loadEnv`, `server.proxy['/backend']` with `changeOrigin` and prefix rewrite.
- [ ] Type the env vars in `src/vite-env.d.ts`.
- [ ] Smoke test: dummy server on the target port, `curl /backend/x` through Vite reaches it with prefix stripped.

## Task 2: http wrapper + token auth

Files: `src/api/http.ts`, `src/api/live.ts`.

- [ ] Replace CSRF code with token helpers (`getToken`, `setToken`) on `localStorage` key `pms_token`.
- [ ] `request(method, path, { params, body })`: JSON body unless FormData; `Authorization: Bearer` when token set; 401 clears token + fires `pms:unauthenticated`.
- [ ] Export `http.get/post/put/patch/delete`.
- [ ] `live.ts`: login stores `token` from `{ token, user }`; logout is POST and clears token; `me()` returns null without a token.
- [ ] `npm run build` and `npm run lint` pass.
