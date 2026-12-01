<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

---

# Project Guide for AI Agents (`quanlycongviec`)

## 1. Stack & Runtime
- **Framework**: Next.js `16.4.6` (App Router, Turbopack), React `19.3.0`, TypeScript `5.x`, Tailwind CSS `4.3.3`.
- **Database**: PostgreSQL via `pg` (`src/lib/db.ts`), configured by `DATABASE_URL` in `.env.local`. No ORM; raw parameterized SQL + idempotent `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` inside `createTables()` in `src/lib/db.ts`.
- **Verification**: Always run `npm run lint` (0 errors; 2 pre-existing warnings in `src/app/login/page.tsx` and `src/components/WorkspaceProvider.tsx`) and `npm run build` (strict Next.js 16 TypeScript + prerender check) after edits.

## 2. Database Tables (`src/lib/db.ts`)
1. `departments`: `id`, `name`, `icon`, `color`, `sort_order`.
2. `users`: `id`, `employee_code` (unique case-insensitive index), `name`, `email` (nullable, unique), `password_hash` (`scryptSync` salt:hash), `role` (`'admin' | 'member'`), `department_id`, `title`, `active`, `created_at`.
3. `boards`: `id`, `department_id`, `icon`, `title`, `description`, `client_name`, `location`, `project_status`, `project_lead`, `columns` (JSONB), `timeline_steps` (JSONB), `sort_order`.
4. `tasks`: `id`, `board_id`, `column_id`, `department_id`, `step_id`, `sponsor`, `handoffs` (JSONB `HandoffEntry[]`), `title`, `description`, `priority`, `tags` (JSONB), `due_date`, `assignee`, `folder_name`, `documents` (JSONB), `subtasks` (JSONB), `history` (JSONB `TaskHistoryEntry[]`), `created_by`, `created_by_id`, `completed_at`, `final_document_id`, `sort_order`, `created_at`.
5. `notifications`: `id`, `recipient_user_id`, `recipient_name`, `type`, `title`, `message`, `board_id`, `task_id`, `actor_name`, `is_read`, `created_at`.
6. `workspace_meta`: one row containing the current workspace `revision` for optimistic concurrency.

## 3. Auth & Session Flow (`src/lib/auth.ts`)
- Cookie `taskflow_session` signed with HMAC-SHA256 using required `SESSION_SECRET` only.
- Users log in via `/login` (`POST /api/auth/login`) using `employeeCode` or `email` + `password`.
- First-time setup uses `POST /api/auth/setup`.
- `getSessionUserId()` uses `await cookies()` (Next.js 16 async cookies API). Note: `/api/auth/me` is dynamic (`ƒ`) and logs a harmless prerender notice during `next build` if statically analyzed, which is expected.

## 4. Client State & API Synchronization (`src/components/WorkspaceProvider.tsx`)
- `WorkspaceProvider` loads authenticated user, departments, users, boards/tasks, and notifications on mount.
- Workspace mutations (`boards` / `tasks`) persist to `PUT /api/workspace` with a `revision` from the last GET. The server rejects stale saves with `409` and filters/authorizes member task access. Department mutations are separate API calls and increment the revision.
- **Important**: When editing users (`PATCH /api/users/[id]`), password updates send `password` (server hashes it when non-empty).

## 5. Core Domain Rules & Conventions
- **Relay Handoff Model (`handoffs`)**:
  - Tasks track sequential steps (`B1`, `B2`, ... via `HandoffEntry` in `src/types/board.ts`).
  - `startedAt`: when the step was assigned/handed off; `acceptedAt`: when the assignee clicked **Nhận việc**; `completedAt`: when handed off to the next step or task is completed.
  - `kind`: `"forward"` (normal progression) or `"revision"` (returned for revision).
- **Task Activity History (`task.history` in `src/components/TaskModal.tsx` & `src/types/board.ts`)**:
  - Allowed `TaskHistoryEntry["action"]` values: `"created" | "status_changed" | "handoff" | "accepted" | "checklist" | "file_uploaded" | "file_removed" | "completed" | "updated"`.
  - Every task mutation (title, description, priority, dueDate, sponsor, assignee, tags, checklist add/toggle/delete, status change, handoff, accept, file upload/remove, complete) must append a `TaskHistoryEntry` with `stepCode` (`currentStepCode`, e.g., `"B1"`, `"B2"`, or `"Khởi tạo"`).
  - The history tab in `TaskModal.tsx` supports filtering by `stepCode` and operation category.
- **Weekly Reports & Gantt (`src/lib/taskMetrics.ts` & `src/app/(workspace)/reports/page.tsx`)**:
  - Uses `Asia/Ho_Chi_Minh` timezone (`formatDateKeyVN`).
  - `getTaskDurations` separates `waitMs` (`startedAt -> acceptedAt`) and `workMs` (`acceptedAt -> completedAt`).
- **React 19 / ESLint**: Avoid `setState` synchronously inside `useEffect` (prefer lazy initializers, refs, or event handlers), and keep TypeScript union checks exact.
