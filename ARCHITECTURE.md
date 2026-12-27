# System boundaries

## Runtime

Use Next.js and TypeScript on Vercel. Tailwind CSS and shadcn/ui provide components, Lucide icons, Motion transitions and Recharts analytics. React Flow renders the graph using ELK.js layout. Keep learning calculations pure with an explicit clock and study timezone.

## Records

- Topic and subtopic IDs remain stable across moves. Store prerequisite edges separately from ordered catalog membership. Seed by LeetCode ID and retain the original practice number.
- A preparation cycle owns dates, availability, planned tasks and rest days. Sessions own timed intervals. Attempts reference a question, cycle and optional session, with outcome, duration, help, tags and timestamp.
- Store notes, snippets, preferences, bookmarks and manual schedule or mastery overrides independently. Derive queues and metrics from effective attempts. Keep revisions for undo, edits and confirmed deletion. Replay affected history chronologically.
- Persist start and pause timestamps immediately. Reconstruct elapsed time across refresh, background tabs and reopening. Prompt for correction on unusually long sessions.

## Storage and access

Use one repository interface with IndexedDB for the prototype and Supabase PostgreSQL for production. Autosave mutations. Migrate through a versioned JSON snapshot with validation, stable IDs and a transaction. Keep the local copy until record counts match. Support full JSON restore with replacement confirmation, Markdown notes export, CSV progress export and backup reminders.

Restrict Google sign-in through Supabase Auth to the owner's verified email. Enforce owner access server-side and with row-level security. Keep privileged keys server-only. Serve reserved mock pairs only through a start action. Exclude unreleased content from public assets, ordinary queries and exports. Use a private deployment source.
