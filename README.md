<div align="center">

<img src="./public/icon.svg" alt="Carbon Logo" width="88" height="88" />

# Carbon

**Visual 3-Layer Software Architecture & AI Context Studio**

*Design your Browser, Server, and Database visually — let Carbon auto-sync your specs and generate laser-focused prompts for any AI coding agent.*

[![Version](https://img.shields.io/badge/version-0.1.0--beta.2-f59e0b?style=flat-square)](./package.json)
[![Status](https://img.shields.io/badge/status-Public%20Beta-blue?style=flat-square)](#versioning--beta-status)
[![License](https://img.shields.io/badge/license-Apache--2.0-10b981?style=flat-square)](./LICENSE)
[![Electron](https://img.shields.io/badge/Electron-45-47848F?style=flat-square&logo=electron&logoColor=white)](https://www.electronjs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

[Why Carbon](#why-carbon) · [Architecture](#3-layer-architecture) · [Features](#key-features) · [Synced Output](#auto-synced-project-output) · [Getting Started](#getting-started) · [PRD](./PRD.md) · [License](./LICENSE)

</div>

---

> [!NOTE]
> **Public Beta (`v0.1.0-beta.2`)**: Carbon is currently in early **Public Beta**. Core 3-layer visual modeling, one-way spec synchronization, UI System Design Rules (`DESIGN_SYSTEM.md`), elastic Bounded Context grids, `.env` credential isolation, and prompt generation are working and tested—while workflows, UI polish, and file conventions continue evolving toward `v1.0.0`. Bug reports, ideas, and feedback are always welcome!

---

## Why Carbon?

Building software with AI coding agents (*vibe coding*) inside a linear chat box breaks down fast:

| Without Carbon | With Carbon |
| :--- | :--- |
| **Context drifts** across long chats; frontend, backend, roles, and DB schemas fall out of sync. | **Single Visual Source of Truth** — one canvas drives `PRD.md`, `DESIGN_SYSTEM.md`, `ARCHITECTURE.md`, `SCHEMA.md`, `GEMINI.md`, and `AGENTS.md`. |
| **Manual Markdown fatigue** — editing spec folders and keeping role names aligned by hand. | **Zero-Touch One-Way Sync** — every node edit debounces and writes clean specs to disk automatically. |
| **Bloated all-at-once prompts** produce brittle code that is painful to verify and debug. | **Atomic Vertical Slice Prompts** — click any `Page -> Endpoint` edge to prompt one full-stack slice at a time. |
| **Risk of leaking secrets** when sharing configs or context with AI agents. | **Safe `.env` Isolation** — real DB credentials stay in git-ignored `.env`; AI agents only see `.env.example`. |

---

## 3-Layer Architecture

Carbon organizes every application along a **left-to-right 3-zone Hybrid Canvas** (`Browser | Server | Database`) so system flows stay intuitive for humans and crystal clear for LLMs:

```mermaid
flowchart LR
  subgraph L1["Layer 1: Browser"]
    P["Page Node (Flow, Role Access, Stacked PNGs)"]
  end

  subgraph L2["Layer 2: Server"]
    BC["Elastic Bounded Context (Auto-Sizing Domain Grid)"]
    EP["Endpoint Node (CRUD Ops, Access Rules, Logic)"]
    BC --- EP
  end

  subgraph L3["Layer 3: Database"]
    DB1["Table Node (Columns and System Fields)"]
    DB2["Related Table (1:1 / 1:N / M:N)"]
    DB1 <--> DB2
  end

  P -- "Vertical Slice Edge" --> EP
  P -. "Domain Slice" .-> BC
  L1 & L2 & L3 --> SYNC["1-Way Auto-Sync (Specs and Safe .env)"]
  SYNC --> AI["Copy-Paste Prompt (Any AI Coding Agent)"]
```

---

## Key Features

### 1. Hybrid 3-Zone Canvas with Resizable Tinted Lanes
* **Full-height tinted layers** visually separate **Browser** (Sky), **Server** (Violet), and **Database** (Emerald) with sticky zone headers and draggable column dividers.
* **24px grid snapping** and **live drag ghost previews** keep architecture diagrams clean while allowing flexible positioning inside each zone.
* **Carbon Paper (Light)** and **Raw Carbon (Dark)** themes crafted for high contrast and zero eye strain.

### 2. Elastic Bounded Contexts (Visual Domain-Driven Design)
* Group related endpoints inside **Bounded Context** containers (e.g., *Products*, *Inventory*, *Transactions*) or keep endpoints standalone.
* Containers **dynamically expand and shrink** on an internal slot grid with collision avoidance and live ghost drop previews.
* Moving an Endpoint into or out of a Bounded Context automatically updates its domain metadata across `ARCHITECTURE.md` and copied prompts.

### 3. Zero-Figma UI Design Workflow (`Ctrl+V` Multi-Section PNGs)
* Every **Page Node** includes a **Copy Design Prompt** button that automatically merges your global visual theme, page flow, access control, and required actions from connected Server endpoints.
* Switch between **Full-Page PNG Mockup** prompts and **Scrollable HTML + Tailwind Preview** prompts.
* Paste (`Ctrl+V`), drag-and-drop, or upload **stacked multi-section PNGs** (`01`, `02`, ...) directly onto a Page Node. Assets are saved cleanly under `docs/designs/{slug}-{uid}-{order}.png` and automatically renamed or cleaned up when pages or images are modified or deleted.

### 4. Role Mismatch Warnings & Visual Slice Tracker
* Define target roles once in **Setup PRD** (e.g., `Admin`, `Cashier`, `Customer`)—they instantly populate `Private` access selectors across Page and Endpoint nodes.
* **Non-blocking mismatch warnings** alert you visually whenever a `Public` Page connects to a `Private` Endpoint or role permissions conflict.
* Track implementation progress right on each edge: **To Do** (Gray) -> **In Progress** (Amber/Blue) -> **Done** (Green).

### 5. Safe Database Configuration (`.env` vs. `.env.example`)
* Configure **PostgreSQL**, **MySQL**, **MariaDB**, **SQLite**, or **MongoDB** inside **Setup PRD**.
* Real credentials (`username`, `password`, connection strings) are written **only to `.env`** and excluded automatically in `.gitignore`—never stored in `.carbon/project.json`, Markdown files, or AI prompts.
* AI agents inspect `.env.example` and `SCHEMA.md` (where `id`, `created_at`, and `updated_at` system columns are automatically assumed).

### 6. Progressive 3-Level Inspector & Zero API Keys
* Every node and edge inspector follows **3 numbered levels**:
  1. **Level 1 — Core Identity**
  2. **Level 2 — Rules & Settings**
  3. **Level 3 — Optional Details & AI Actions** *(with destructive Delete safely isolated at the bottom)*
* **0 API Keys Required:** Copy your **Bootstrap Prompt** once, then build feature-by-feature using **Vertical Slice Prompts** in Gemini, Claude Code, Codex, Cursor, or any AI agent.

---

## Auto-Synced Project Output

Point Carbon at any **empty** local folder (non-empty non-Carbon folders are strictly guarded against accidental overwrites) and it maintains this workspace structure automatically:

```text
my-app/
├── .carbon/
│   └── project.json          # Internal Carbon canvas state (never stores DB secrets)
├── .env                      # Real database connection values (git-ignored)
├── .env.example              # Safe env template shared with AI coding agents
├── .gitignore                # Automatically protects .env / .env.local
├── PRD.md                    # App summary, visual theme, target roles, pages
├── DESIGN_SYSTEM.md          # UI System Design Rule (template, 50–950 color leveling, optional icons)
├── GEMINI.md                 # System rules & spec pointers for Gemini CLI/agents
├── AGENTS.md                 # Universal AI agent instructions mirror
├── ARCHITECTURE.md           # 3-layer mappings, Bounded Contexts, CRUD & access rules
├── SCHEMA.md                 # Tables, fields (+ auto id/timestamps), & relations
└── docs/
    └── designs/
        ├── checkout-page-482-01.png
        └── checkout-page-482-02.png
```

### Example Vertical Slice Prompt
Selecting a `Page -> Endpoint` edge copies a focused prompt like this (generated in **English** or **Indonesian**, matching your project's Output Language setting):

```text
Implement the vertical slice for feature "Create Transaction" triggered from page "Checkout Page".
Read project rules in GEMINI.md / AGENTS.md and full context in PRD.md, ARCHITECTURE.md, and SCHEMA.md.

Scope of Work:
- Frontend (Page): "Checkout Page" (Access: Private — Role: Cashier)
  - UI Flow: Select items, review cart totals, and submit checkout payment.
  - Design References (ordered top-to-bottom): docs/designs/checkout-page-482-01.png, docs/designs/checkout-page-482-02.png
- Backend (Endpoint): "Create Transaction" in Bounded Context "Transactions"
  - CRUD Operations: Create, Update (choose the most idiomatic HTTP method & route path for the stack)
  - Endpoint Access: Private — Role: Cashier
  - Business Logic: Validate stock quantities, record order line items, and compute totals.
  - Validation / Preconditions: Cart cannot be empty; stock must cover requested quantities.
  - Expected Result: Persist order and return transaction receipt summary.
- Database (PostgreSQL, Auto-mapped by AI from SCHEMA.md; env config follows .env.example without reading .env): Automatically determine which tables and relationships from SCHEMA.md this endpoint should read or mutate (available tables: orders, products).

Definition of Done:
1. End-to-end integration works seamlessly from Frontend -> Backend -> Database.
2. Access control (Public/Private & Role checks) is enforced in both frontend and backend.
3. Write automated tests verifying the happy path, validation rules, and role authorization.
```

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Desktop Shell** | Electron 45 + Node.js (`electron/main.ts`, `projectFs.ts`) |
| **Frontend UI** | React 19, TypeScript 5.8, Tailwind CSS v4, Lucide Icons |
| **Node Canvas** | `@xyflow/react` (React Flow 12) + custom elastic grid & edge engine |
| **State Management** | Zustand 5 |
| **Build & Testing** | Vite 6, esbuild, Vitest 5, Electron Builder 26 |

---

## Getting Started

### Prerequisites
* **Node.js** `20+` and **npm**

### Run Locally in Development
```bash
git clone https://github.com/andrr64/Carbon-for-AI-Software-Engineering.git
cd Carbon-for-AI-Software-Engineering
npm install
npm run dev
```

### Verification & Desktop Packaging
```bash
# Type-check TypeScript
npm run typecheck

# Run unit tests (Vitest)
npm test

# Build Electron + Vite bundle
npm run build

# Package desktop installers (NSIS/Portable, DMG/ZIP, AppImage/DEB)
npm run dist:win
npm run dist:mac
npm run dist:linux
```

---

## Documentation

* [Product Requirements Document (PRD)](./PRD.md) — Complete functional specifications, non-goals, data hygiene rules, and Beta acceptance criteria.
* [Attribution Notice](./NOTICE) — Official copyright & project attribution record.

---

## Versioning & Beta Status

Carbon follows **Semantic Versioning (`MAJOR.MINOR.PATCH-prerelease`)**:

* **Current Version:** `0.1.0-beta.2`
* **`0.x.y` (Pre-1.0):** Features, specs, and internal workflows are actively evolving before the `1.0.0` stable release.
* **`-beta.N`:** Public Beta build ready for testing and real-world experimentation; feedback may introduce adjustments ahead of `0.1.0` and `1.0.0`.

---

## License & Attribution

Copyright © 2026 **Derza Andreas** — Released under the **[Apache License 2.0](./LICENSE)** with mandatory attribution in **[NOTICE](./NOTICE)**.

Anyone is welcome to use, modify, and distribute this software (for personal or commercial use), **provided you retain clear attribution mentioning:**
* **Carbon**
* **Derza Andreas**

Per **Section 4(c) and 4(d)** of the Apache License 2.0, any redistribution or derivative work must preserve the copyright notice and the contents of the [`NOTICE`](./NOTICE) file in source code, documentation, or application credits.
