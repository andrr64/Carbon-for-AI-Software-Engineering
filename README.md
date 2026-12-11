<div align="center">

<img src="./public/icon.svg" alt="Carbon Logo" width="80" height="80" />

# Carbon

**Plan your app visually before you prompt your AI coding assistant.**

Design your screens, server actions, and database tables on one calm canvas, and let Carbon keep your project documentation and copy-paste prompts ready to go.

[![Version](https://img.shields.io/badge/version-0.2.0--beta-f59e0b?style=flat-square)](https://github.com/andrr64/Carbon-for-AI-Software-Engineering/releases)
[![Status](https://img.shields.io/badge/status-Public%20Beta-blue?style=flat-square)](https://github.com/andrr64/Carbon-for-AI-Software-Engineering/releases)
[![License](https://img.shields.io/badge/license-Apache--2.0-10b981?style=flat-square)](./LICENSE)
[![Platforms](https://img.shields.io/badge/platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-52525b?style=flat-square)](#download--run)

[How It Works](#how-it-works) · [Themes & Modes](#themes--website-modes) · [What Carbon Generates](#what-carbon-saves-in-your-project-folder) · [Download & Run](#download--run) · [FAQ](#frequently-asked-questions) · [License](#license--attribution)

<br />

<img src="./docs/screenshots/01-canvas-light.png" alt="Carbon 3-layer visual canvas showing Browser, Server, and Database columns" width="100%" />

</div>

---

> [!NOTE]
> **Public Beta (`v0.2.0-beta`)**: Carbon is a local-first desktop app with no login and no API keys required. Core visual planning, automatic spec syncing, UI design rules, safe `.env` handling, and prompt generation are ready to test today. Feedback and bug reports are welcome.

---

## Why Use Carbon?

Building an entire app inside a single long AI chat gets messy quickly. Details drift, pages stop matching backend rules, and writing specification files by hand slows you down.

| Without Carbon | With Carbon |
| :--- | :--- |
| App details scatter across long chat threads and fall out of sync. | One visual map keeps your screens, server actions, roles, and tables aligned. |
| You have to write and update `PRD.md` or instruction files manually. | Every edit on the canvas automatically saves clean files into your project folder. |
| Asking an AI to build the whole app at once leads to fragile code. | Click any connection line to copy a focused prompt for one feature at a time. |
| Database passwords can accidentally leak into prompts or Git history. | Real credentials stay in a local `.env` file while AI agents only see `.env.example`. |

---

## How It Works

### 1. Set up your project and visual style

Open Carbon and choose an **empty folder** on your computer for a new project (Carbon checks first so it never overwrites existing non-Carbon files), or reopen a recent project with one click.

In **Setup PRD**, you fill out your app basics in one place:
* **Project details & output language:** Name your app, describe what it does, and choose whether generated files and prompts should be written in **English** or **Indonesian**.
* **User roles:** Add roles like `Admin`, `Cashier`, or `Customer`. Carbon automatically adds them to permission dropdowns across your screens and server actions.
* **UI System Design Rule:** Pick a visual template (such as *Modern Minimalist*, *Clean Corporate*, *Playful & Friendly*, or *Warm Editorial*), select your primary brand color, and choose Light, Dark, or Both modes. Carbon generates a full `50–950` color scale and writes your styling rules to `DESIGN_SYSTEM.md`.
* **Optional database setup:** Pick PostgreSQL, MySQL, MariaDB, SQLite, or MongoDB. Your username and password stay inside `.env` (automatically ignored by Git) and never appear in AI prompts.

<p align="center">
  <img src="./docs/screenshots/02-setup-prd.png" alt="Setup PRD screen showing project identity, language selector, stack preset, and user roles" width="100%" />
</p>

<p align="center">
  <img src="./docs/screenshots/03-design-system.png" alt="UI System Design Rule card with templates and 50-950 color scale alongside safe database configuration" width="100%" />
</p>

---

### 2. Map your app visually across 3 layers

Switch to the **Canvas** tab to lay out how your app works from left to right:

* **Browser (Blue):** Add the pages users visit, write a short note on what happens on each screen, and mark whether the page is `Public` or restricted to specific roles. You can also connect pages together to plan navigation flows.
* **Server (Purple):** Add backend actions (like *Create Order* or *Browse Menu*), pick the actions they perform (`Create`, `Read`, `Update`, `Delete`), and group related actions inside auto-resizing **Bounded Context** containers. If a `Public` page connects to a `Private` action, Carbon warns you right on the line.
* **Database (Green):** Add tables and columns using plain types like *Text*, *Number*, *Decimal*, *Date/Time*, *Boolean*, *Choice*, or *File/URL* (standard `id` and timestamp columns are added automatically). Connect tables with plain-language relationships like *"1 order can have many order items"*.

---

### 3. Attach UI mockups without Figma (optional)

Every Page card includes a **Copy Design Prompt** button that combines your project theme, screen description, and connected server actions.

1. Choose **Full-Page PNG Mockup** or **HTML + Tailwind Preview** and copy the prompt into your preferred AI design or chat tool.
2. Press `Ctrl+V` (or drag and drop) to paste one or more mockup screenshots straight onto the Page card in top-to-bottom order.
3. Carbon saves and numbers the images in `docs/designs/` automatically, and renames or cleans them up if you rename or delete the page.

---

### 4. Copy prompts and build one feature at a time

Carbon does not require any API key or subscription. When you are ready to build:

1. Click **Copy Bootstrap Prompt** in the top bar once and paste it into Gemini, Claude Code, Codex, Cursor, or any AI coding assistant to initialize the project foundation.
2. Click any connection line between a Page and a Server action to open the right-hand **Feature Slice** panel.
3. Click **Copy Feature Prompt** and paste it into your AI assistant. Carbon bundles the screen flow, design mockup paths, backend rules, role permissions, and relevant database schema context into one clear prompt.
4. Track your progress right on the canvas by switching each line between **To Do**, **In Progress**, and **Done**.

<p align="center">
  <img src="./docs/screenshots/04-slice-inspector.png" alt="Carbon canvas highlighting a single feature flow with the Feature Slice panel open on the right" width="100%" />
</p>

---

## Themes & Website Modes

### Light & Dark Themes

Switch anytime between **Carbon Paper** (Light) and **Raw Carbon** (Dark) from the top bar or welcome screen.

<p align="center">
  <img src="./docs/screenshots/05-canvas-dark.png" alt="Carbon 3-layer canvas in Raw Carbon dark mode" width="100%" />
</p>

### Static Website Mode

Building a landing page, portfolio, or company site without a server or database? Select the **`Static (HTML + CSS + JS)`** preset in **Setup PRD**. Carbon automatically simplifies the canvas to a clean single **Browser** layer focused on pages, UI mockups, and page-to-page navigation prompts.

<p align="center">
  <img src="./docs/screenshots/06-static-mode.png" alt="Carbon simplified 1-layer Browser canvas for static websites with page navigation inspector open" width="100%" />
</p>

---

## What Carbon Saves in Your Project Folder

As you work, Carbon keeps these files up to date inside your chosen folder automatically:

| File or Folder | What it is for |
| :--- | :--- |
| `PRD.md` | Your app summary, visual theme, user roles, and page list. |
| `DESIGN_SYSTEM.md` | Layout template, `50–950` brand color scale, light/dark tokens, and icon preferences. |
| `ARCHITECTURE.md` | Full map of your screens, server actions, feature groups, and access rules. |
| `SCHEMA.md` | Database tables, columns, and table relationships. |
| `GEMINI.md` & `AGENTS.md` | Project instructions so AI coding assistants know which spec files to read first. |
| `docs/designs/` | Ordered PNG mockups pasted onto your Page cards. |
| `.env` & `.env.example` | Real database credentials stay private in `.env` (git-ignored); AI tools only read `.env.example`. |
| `.carbon/project.json` | Internal canvas positions and progress state (never stores database passwords). |

<details>
<summary>See an example of a copied Feature Prompt</summary>

```text
Implement the vertical slice for feature "Create Order" triggered from page "Checkout Page".
Read project rules in GEMINI.md / AGENTS.md and full context in PRD.md, ARCHITECTURE.md, and SCHEMA.md.

Scope of Work:
- Frontend (Page): "Checkout Page" (Access: Private - Role: Cashier)
  - UI Flow: Cashier reviews cart items, applies discounts, and confirms payment.
  - Design References (ordered top-to-bottom): docs/designs/checkout-page-204-01.png
- Backend (Endpoint): "Create Order" in Bounded Context "Orders & Billing"
  - CRUD Operations: Create, Read (choose the most idiomatic HTTP method & route path for the stack)
  - Endpoint Access: Private - Role: Cashier
  - Business Logic: Validate item stock, save order lines, and return receipt summary.
  - Validation / Preconditions: Cart cannot be empty; stock must cover requested quantity.
  - Expected Result: Order saved and receipt summary returned.
- Database (PostgreSQL, Auto-mapped by AI from SCHEMA.md; env config follows .env.example without reading .env): Automatically determine which tables and relationships from SCHEMA.md this endpoint should read or mutate (available tables: products, orders, order_items).

Definition of Done:
1. End-to-end integration works from Frontend -> Backend -> Database.
2. Access control (Public/Private & Role checks) is enforced in both frontend and backend.
3. Write automated tests verifying the happy path, validation rules, and role authorization.
```

</details>

---

## Download & Run

Download the desktop installer for **Windows**, **macOS**, or **Linux** from the **[GitHub Releases](https://github.com/andrr64/Carbon-for-AI-Software-Engineering/releases)** page.

<details>
<summary>Prefer to run Carbon from source? (requires Node.js 20+)</summary>

```bash
git clone https://github.com/andrr64/Carbon-for-AI-Software-Engineering.git
cd Carbon-for-AI-Software-Engineering
npm install
npm run dev
```

</details>

---

## Frequently Asked Questions

**Do I need an OpenAI, Gemini, or Anthropic API key to use Carbon?**
No. Carbon works offline on your machine and generates copy-paste prompts you can use with whatever AI tool or subscription you already have.

**Which AI coding tools work with Carbon?**
Any of them. Carbon generates standard `AGENTS.md` and `GEMINI.md` instruction files alongside Markdown specs, so Gemini CLI, Claude Code, Codex, Cursor, Windsurf, and web chat assistants can all read your project cleanly.

**Are my project files and database passwords safe?**
Yes. Everything stays locally in your project folder. Database usernames and passwords are written only to `.env` (excluded from Git via `.gitignore`) and are never included in `.carbon/project.json`, Markdown files, or copied prompts.

**Can I use Carbon for a simple website without a backend?**
Yes. Select `Static (HTML + CSS + JS)` in **Setup PRD** and Carbon switches to a single **Browser** layer for planning pages, mockups, and navigation links.

**Can I change the language of generated files and prompts?**
Yes. Switch between **English** and **Indonesia** anytime in **Setup PRD**, and Carbon updates your synced files and copied prompts to match.

---

## License & Attribution

* [Product Requirements Document (PRD)](./PRD.md)
* [Attribution Notice](./NOTICE)

Copyright © 2026 **Derza Andreas**. Released under the **[Apache License 2.0](./LICENSE)** with mandatory attribution in **[NOTICE](./NOTICE)**.

Anyone is welcome to use, modify, and distribute this software for personal or commercial projects, provided you keep clear attribution mentioning **Carbon** and **Derza Andreas** and preserve the copyright notice and [`NOTICE`](./NOTICE) file in derivative works or documentation.
