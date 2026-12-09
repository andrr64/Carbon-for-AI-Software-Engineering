# Product Requirements Document (PRD): Carbon

| Attribute | Detail |
| :--- | :--- |
| **Product Name** | Carbon |
| **Version** | `0.1.0-beta.1` (Public Beta) |
| **Platform** | Desktop App (Electron — React Web UI + Node.js) |
| **Architecture** | Local-First, Single-User, Zero API Keys Required |
| **App Role** | **Single Role: Builder** — no login, no authentication, no multi-user accounts |
| **Target Users** | Non-technical builders, solo founders, indie makers, and *vibe coders* building software with AI coding agents (Gemini, Codex, Claude Code, Cursor, etc.) |

---

## 1. Executive Summary

**Carbon** is a local-first desktop studio for visual 3-layer software architecture (**Browser – Server – Database**). It enables builders to design application flows visually without manually creating, formatting, or synchronizing Markdown specifications on disk. Carbon offers calm, high-contrast **Carbon Paper (Light)** and **Raw Carbon (Dark)** themes engineered for low eye strain and clear visual hierarchy.

Every edit on the canvas automatically syncs (one-way) to the user's local project folder as structured context files (`PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`, `.env.example`, and design PNG assets). Builders simply copy ready-to-use prompts—both **UI Design Prompts** and **Vertical Slice Feature Prompts**—and paste them directly into their preferred AI coding or design agent.

---

## 2. Problem Statement, Goals, & Non-Goals

### Core Problems Solved
1. **Scattered Context in Linear Chat:** AI coding agents frequently hallucinate and drift out of sync across frontend, backend, access control, and database schemas when requirements live in fragmented chat history.
2. **File & Markdown Management Friction:** Non-technical builders struggle with manual Markdown editing, consistent role naming, and organizing specification directories.
3. **Overloaded All-at-Once Prompts:** Asking an AI agent to build an entire application in a single prompt produces brittle, unmaintainable, and hard-to-test code.

### Beta Goals
* Eliminate the need to manually open or edit specification/Markdown files.
* Guarantee consistency across access control (`Public` / `Private` & Roles) and cross-layer flows (`Browser -> Server -> Database`).
* Provide a zero-Figma UI workflow via an automatic design prompt generator and multi-image paste (`Ctrl+V` PNG).
* Decompose AI coding agent execution into verifiable **Vertical Slices** (`Page -> Endpoint` or `Page -> Bounded Context`).
* Safeguard database credentials via strict separation of `.env` (git-ignored) and `.env.example` (AI-safe).

### Non-Goals (Out of Scope)
* **No user accounts, login, or RBAC** inside Carbon itself (single local `Builder` role only).
* **No built-in LLM API key integration** (zero API keys; copy-paste workflow first).
* **No two-way code-to-canvas synchronization** (the visual canvas remains the single source of truth).
* **No Figma API or Figma MCP dependency**.
* **No real-time multi-user collaboration or cloud storage**.
* **No manual HTTP method (`GET`/`POST`/`PUT`/`DELETE`) or URL route configuration** on Endpoint nodes—technical routing is delegated to the AI coding agent.

---

## 3. Users & Roles (Single App Role)

Carbon itself has **1 Role**:

* **Builder (Single Local User)**
  * Opens Carbon directly into the Welcome / Recent Projects screen or project workspace without any login gate.
  * Has full local access to choose folders, configure PRD settings, manage nodes/edges, paste UI mockups, copy prompts, and track slice progress.

> **Important Distinction:**
> * **Carbon App Role:** Only **1 Role** (`Builder`). Carbon itself does not have registration, login, or user management.
> * **Target App Roles:** Inside **Setup PRD**, the Builder defines the domain roles for the *application being designed* (e.g., `Admin`, `Cashier`, `Customer`), which are parsed into node access controls and generated docs.

---

## 4. Core User Flow

1. **Select Project Folder:** The Builder selects an **empty** local directory for a new project (or opens an existing Carbon project containing `.carbon/project.json` or legacy `.vcm/project.json` via the folder picker or *Recent Projects*). Non-empty directories without an existing Carbon manifest are safely rejected.
2. **Configure Setup PRD:** The Builder enters the target project name, short summary, **Output Language (`Indonesian` / `English`)**, optional tech stack preference, global visual theme/colors, target app roles, and optional database `.env` configuration.
3. **Design the 3-Layer Architecture (Hybrid 3-Zone Canvas):**
   * Add **Page Nodes (Browser)** with flow descriptions and access rules (`Public` by default, or `Private`: `All Roles` / specific roles).
   * Optionally create **Bounded Context** containers in the Server layer, then add **Endpoint Nodes** (either inside a `Bounded Context` or standalone/unbounded) with **CRUD** operations, access rules, and business logic notes.
   * Add **Database Nodes** defining entities and fields (standard `id`, `created_at`, `updated_at` system columns are automatically assumed in `SCHEMA.md`) and draw **Table Relations** between database nodes.
   * Draw **Flow Connections**: `Page -> Endpoint` or `Page -> Bounded Context` (Server-to-Database mapping is resolved automatically by the AI agent from `SCHEMA.md`).
4. **Attach UI Design Mockups (Optional):** Inside a Page Node, click **Copy Design Prompt**, run it in an AI designer (e.g., Gemini, ChatGPT), and paste (`Ctrl+V`), drag-and-drop, or upload ordered PNG sections top-to-bottom.
5. **Automatic One-Way Sync:** Every change debounces and writes updated Markdown files (`PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`), `.env` / `.env.example` / `.gitignore`, and `docs/designs/` images to disk.
6. **Execute with an AI Coding Agent:**
   * At project start, click **Copy Bootstrap Prompt** and paste it into the AI coding agent.
   * For each feature slice, click a **`Page -> Endpoint`** or **`Page -> Bounded Context`** edge, copy its **Feature Slice Prompt**, paste it into the AI agent, and mark the edge **Done** once verified.

---

## 5. Functional Requirements

### FR-01: Project Management & Local One-Way Auto-Sync
* Select local project directories via the native Electron dialog or reopen from **Recent Projects**.
* **Strict Empty Folder Check:**
  * New projects require a **completely empty** folder.
  * If a chosen folder already contains files/subfolders without `.carbon/project.json` (or `.vcm/project.json`), Carbon displays a warning and refuses to overwrite or initialize inside it.
  * Existing Carbon folders load directly into the workspace.
* Internal canvas state (node positions, lane widths, edges, slice progress) persists in `.carbon/project.json`.
* Edits automatically sync (debounced) to disk using the project's **Output Language**:
  * `PRD.md` — Target app overview, visual theme, roles, and page/feature list.
  * `GEMINI.md` & `AGENTS.md` — AI agent coding rules, chosen tech stack, and mandatory instructions to read `PRD.md`, `ARCHITECTURE.md`, `SCHEMA.md`, and `.env.example` (`AGENTS.md` is always generated for cross-agent compatibility).
  * `ARCHITECTURE.md` — 3-layer mapping (`Browser -> Bounded Context / Endpoint -> Database`), CRUD operations, access control rules, and mismatch warnings in an LLM-friendly format.
  * `SCHEMA.md` — Entity/table definitions, columns (with implicit `id`, `created_at`, `updated_at`), inter-table relationships, and database engine context.
  * `.env` & `.env.example` — Real database credentials are stored **only** in `.env`, while `.env.example` records safe structural placeholders without secrets.
  * `.gitignore` — Ensures `.env`, `.env.local`, and `.env.*.local` remain ignored by Git while allowing `.env.example`.
  * `docs/designs/{page-slug}-{3-digit-uid}-{order}.png` — Ordered UI mockup assets per Page Node.

### FR-02: Setup PRD Tab (Command Center)
* Clean configuration form covering:
  * **Target Project Name & Summary**
  * **Output Language (`Indonesian` / `English`)** — controls generated Markdown files and copied prompt templates.
  * **Tech Stack Preference** (preset choices or custom stack written to `GEMINI.md` and `AGENTS.md`).
  * **Global Visual Theme & Style** (primary color, **target theme mode: `Light` / `Dark` / `Both`**, UI style notes).
  * **Target App Roles** (add, rename, delete; e.g., `Admin`, `Cashier`, `Customer`).
  * **Database Configuration (`.env`):** Supports `PostgreSQL`, `MySQL`, `SQLite`, `MariaDB`, and `MongoDB` with host, port, database name, username, password, SQLite file path, and SSL toggle. Real credentials (`username` and `password`) are **never** written to `.carbon/project.json`, `.env.example`, Markdown specs, or AI prompts.
* **Role Auto-Parse & Sync:**
  * Roles added in Setup PRD immediately appear under `Private` access selectors in all Page and Endpoint nodes.
  * Renaming a role automatically updates all referencing nodes.
  * Deleting an in-use role safely detaches it from affected nodes with clear feedback.

### FR-03: 3-Layer Node Canvas (Hybrid Layout)
* **Hybrid Canvas Layout:** Supports smooth pan & zoom across **3 full-height tinted left-to-right zones** (`Layer 1: Browser` | `Layer 2: Server` | `Layer 3: Database`) with sticky headers and draggable zone dividers so layers stay clean while nodes move freely inside their respective zones.
* **Grid Snapping & Drag Ghost Previews:** Nodes snap to a 24px canvas grid and display live ghost shadows during drag operations.

#### A. Layer 1 — Browser (Page Node)
* **Attributes:**
  * Page Name (required).
  * Flow & Interaction Description (free-text summary).
  * **Page Access Control:**
    * Default: **`Public`** (accessible without authentication).
    * Can be set to **`Private`**: **`All Roles`** or **`Specific Roles`** (multi-select from PRD roles).
  * **Multi-Section Design Image Slots:**
    * Supports `Ctrl+V` clipboard paste, drag-and-drop, and file upload (saved as `.png`).
    * Supports multiple ordered sections (`01`, `02`, ...) with reordering and deletion.
    * Uses collision-free filenames: `docs/designs/{page-slug}-{3-digit-uid}-{order}.png`.
    * Renaming a Page Node, removing a slot, or deleting a Page Node automatically renames or deletes matching PNG files on disk.
* **Special Action:** **Copy Design Prompt** button (see FR-04).

#### B. Layer 2 — Server (Bounded Context & Endpoint Node)
* **Bounded Context Container (Optional & Elastic):**
  * Visual domain container grouping related endpoints (e.g., *Products*, *Inventory*, *Transactions*).
  * **Elastic Grid Sizing:** Containers dynamically expand and shrink to fit nested endpoints arranged on an internal slot grid with collision avoidance and drag-in/drag-out ghost previews.
  * Automatically propagates its name as the *Domain / Bounded Context* attribute to all nested endpoints; dragging an endpoint in or out updates its domain immediately.
* **Endpoint Node:**
  * Action / Endpoint Name (e.g., `Create Transaction`).
  * **CRUD Operation Types:** Multi-select (`Create`, `Read`, `Update`, `Delete`) — intentionally omits manual HTTP verbs or URL paths so the AI coding agent designs idiomatic API contracts.
  * **Endpoint Access Control:** Defaults to **`Public`**, or **`Private`** (`All Roles` / specific PRD roles).
  * Business rules, validation notes, and expected outcomes.

#### C. Layer 3 — Database (Database Node & Relations)
* **Database Node Attributes:**
  * Entity / Table Name (e.g., `products`, `orders`).
  * Fields / Columns using intuitive non-jargon data types (Text, Number, Decimal/Currency, Date/Time, Boolean, Enum/Status, File/URL).
  * **Implicit System Columns:** Standard columns (`id`, `created_at`, `updated_at`) are automatically documented in `SCHEMA.md` without manual entry.
* **Table Relations:**
  * Created by connecting two Database nodes in Layer 3 and selecting plain-language relationship sentences (e.g., *"1 [Product] has many [Order Items]"*, *"Each [Order] belongs to 1 [Customer]"*, *"Many [Products] can belong to many [Categories]"* representing `1:1`, `1:N`, and `M:N`).

#### D. Edges, Access Mismatch Warnings, & Progress Tracker
* **Valid Connections:**
  1. `Page Node -> Endpoint Node` (Feature interaction — atomic **Vertical Slice**).
  2. `Page Node -> Bounded Context` (Domain interaction — **Vertical Slice** where the AI designs required domain endpoints).
  3. `Database Node <-> Database Node` (Entity relationship).
  * *(Note: No manual `Endpoint -> Database` edges are required; Layer 3 feeds `SCHEMA.md` so the AI agent infers table reads/writes accurately.)*
* **Role Mismatch Warning:**
  * When a connected `Page` and `Endpoint` (or nested endpoints inside a connected `Bounded Context`) have conflicting access policies (e.g., a `Public` Page calling a `Private` Endpoint, or a Page allowing a Role excluded by the Endpoint), Carbon shows a **non-blocking visual warning** on the edge and nodes.
* **Vertical Slice Progress Tracker:**
  * Attached to every `Page -> Endpoint` and `Page -> Bounded Context` edge with 3 states:
    * `To Do` (Gray)
    * `In Progress` (Amber/Blue)
    * `Done` (Green)
* **Path Highlighting:**
  * Selecting a slice edge highlights the source Page and target Endpoint / Bounded Context while dimming unrelated nodes.

### FR-04: Zero-API-Key Prompt Generator
All generated prompts honor the project's **Output Language (`Indonesian` / `English`)** setting.

#### 1. UI Design Prompt (Inside Page Node)
* Automatically merges:
  * Global visual theme & palette from Setup PRD.
  * Page name, access control, and flow description.
  * Required UI actions derived from connected Server endpoints/contexts (still works even if unconnected).
* Includes 2 output modes:
  * **Full-Page PNG Mockup:** Instructs an AI image/UI designer to generate an unclipped vertical portrait mockup.
  * **HTML + Tailwind Preview Canvas:** Instructs an AI assistant to render a scrollable HTML + Tailwind prototype that the Builder can screenshot and paste via `Ctrl+V`.

#### 2. Global Bootstrap Prompt
* One-click header action generating a project initialization prompt instructing the AI coding agent to read `GEMINI.md` / `AGENTS.md` and `PRD.md`, scaffold backend modules by `Bounded Context`, initialize database schemas from `SCHEMA.md`, and configure environment variables using `.env.example`.

#### 3. Vertical Slice Feature Prompt (Per Edge)
* Triggered when selecting any `Page -> Endpoint` or `Page -> Bounded Context` edge.
* Includes:
  * Directives to read `GEMINI.md` / `AGENTS.md`, `PRD.md`, `ARCHITECTURE.md`, and `SCHEMA.md`.
  * Ordered UI design image paths (`docs/designs/...`) when attached.
  * Server target details (Domain/Bounded Context, CRUD operations, business rules, and exact role access rules).
  * Instructions for the AI agent to select relevant tables and relations from `SCHEMA.md` (listing available tables as context).
  * Definition of Done: end-to-end integration, role-based access enforcement, and automated tests.

### FR-05: Dual Theme & 3-Level Progressive Disclosure Inspector
* **Light & Dark Themes:** 1-click switch between **Carbon Paper (Light)** and **Raw Carbon (Dark)** on both the Welcome Screen and Workspace TopBar, persisted locally with WCAG AA contrast.
* **3-Level Right Inspector Panel:**
  1. **Level 1 — Required (Core):** Prominent primary identity card (Page name, Endpoint action, Table name).
  2. **Level 2 — Settings:** Core rules (human-readable access options, CRUD checkboxes with plain meanings, columns, progress status).
  3. **Level 3 — Optional & AI Actions:** Collapsible advanced notes/validation, raw prompt previews, and copy actions—with destructive **Delete** actions safely isolated at the bottom.

---

## 6. Target Project Output Structure

When a Builder initializes or edits a project folder (e.g., `my-store-app/`), Carbon automatically generates and maintains:

```text
my-store-app/
├── .carbon/
│   └── project.json          # Internal Carbon canvas state (zero DB secrets)
├── .env                      # Real database credentials (auto-ignored by Git)
├── .env.example              # Safe environment variable template for AI agents
├── .gitignore                # Automatically excludes .env files from Git
├── PRD.md                    # Target app overview, theme, roles, and pages
├── GEMINI.md                 # System rules & reading instructions for Gemini/AI
├── AGENTS.md                 # Cross-agent standard mirror instructions
├── ARCHITECTURE.md           # 3-layer flow map, CRUD, access control, contexts
├── SCHEMA.md                 # Tables, columns (+ auto id/timestamps), & relations
└── docs/
    └── designs/
        ├── checkout-page-482-01.png
        └── checkout-page-482-02.png
```

---

## 7. Non-Functional Requirements

* **Native Desktop File System Access (Electron):** Runs as a cross-platform Electron desktop app with seamless local disk read/write without browser directory-permission resets.
* **Offline-First & Local Privacy:** All project manifests, recent project lists, credentials, and design images live 100% locally on the Builder's machine.
* **Debounced Auto-Sync Responsiveness:** Disk writes are debounced so dragging nodes and typing remain fluid without UI stalls.
* **Low Cognitive Load:** Clear terminology, plain-language helper hints, readable typography, high contrast across both themes, and 3-level progressive disclosure.
* **Data Integrity & Disk Hygiene:** Strict empty-directory guard on initialization and automatic cleanup/renaming of `docs/designs/` assets when slots or nodes are modified or deleted.

---

## 8. Beta Acceptance Criteria

The Beta release (`0.1.0-beta.1`) is verified when a Builder can complete the full workflow without manually opening a text editor:
- [x] Pick an empty local directory (and observe non-empty non-Carbon folders safely rejected) and verify automatic creation of `.carbon/project.json`, `PRD.md`, `GEMINI.md`, `AGENTS.md`, `ARCHITECTURE.md`, `SCHEMA.md`, `.env`, `.env.example`, and `.gitignore`.
- [x] Configure **Output Language (`Indonesian` / `English`)**, database `.env` settings, and roles in Setup PRD, propagate roles to Page & Endpoint access controls, and see non-blocking mismatch warnings on conflicting connections.
- [x] Build a 3-layer graph with Page nodes, Bounded Contexts (with elastic grid resizing), CRUD Endpoint nodes, and Database nodes + relations, then connect `Page -> Endpoint` / `Page -> Bounded Context`.
- [x] Copy a **Design Prompt**, paste (`Ctrl+V`) ordered PNG mockups saved to `docs/designs/{slug}-{3-digit-uid}-{order}.png`, and verify automatic cleanup when images or pages are deleted.
- [x] Copy **Bootstrap** and **Vertical Slice** prompts containing design image paths, Bounded Contexts, CRUD operations, role checks, and database schema references.
- [x] Update edge progress status (`To Do` / `In Progress` / `Done`) and persist canvas layout and state across restarts.
- [x] Switch smoothly between **Light** and **Dark** themes and edit properties across the 3-level inspector panel.

---

## 9. Locked Architecture Decisions

- [x] **Layer 3 UX (Database):** Draw edges between Database nodes and pick plain-language relationships (`1:1`, `1:N`, `M:N`), while system columns (`id`, `created_at`, `updated_at`) are automatically assumed in `SCHEMA.md`.
- [x] **Hybrid Canvas Layout:** Pan & zoom workspace anchored by 3 resizable left-to-right layer columns (`Browser | Server | Database`).
- [x] **Desktop Runtime:** Built with Electron (React + TypeScript + Vite + Node.js) for reliable cross-OS local file synchronization.
