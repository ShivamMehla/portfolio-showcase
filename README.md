# Form Folio — Class Version

## Run

Extract the ZIP and open index.html in a modern browser. For account creation and password sign-in, use localhost or HTTPS, for example VS Code Live Server or GitHub Pages. The sample account buttons let you try both roles.

## Team parts

- HTML member works on index.html. All page sections, input forms, tables, labels, and the details dialog are in this file.
- CSS member works on styles.css. It uses selectors, colours, the box model, typography, hover and focus states, Grid/Flexbox, and two media queries.
- JavaScript member works on app.js. Its numbered comments separate data, storage, navigation, account actions, filtering, CRUD, review, and reports.

## Connection to the supplied class material

All 15 attached PPTX files and the JavaScript fundamentals PDF were used as reference material. Duplicate lecture files cover the same topics.

- Lec 1, 2 and 3, Lec 4,5 and Lec 6 cover the document structure, headings, text elements, attributes, and block/inline elements.
- Lec 7,8 covers lists. Activity updates use an unordered list.
- Lec 9,10 covers links, images and tables. Projects use category artwork and optional external links. Reports use tables.
- Lec 11,12 covers forms and controls. Sign-in, registration and project editing use labels, inputs, select menus, textareas and buttons.
- Semantic HTML & Page Structure covers header, nav, main, section, article, aside, footer, accessible names, and headings.
- Forms, Tables & Responsive Structure covers native form validation, table captions, header scope and responsive structure.
- Miscellaneous Tags from UNIT-1 provides additional semantic context. Tags are chosen according to their meaning.
- Lec 13,15,16 covers external CSS, selectors and typography.
- Lec 19 covers table and form styling.
- Both Lec 22,23,24,25,26 files cover external JavaScript, variables, decisions, loops and popup boxes. Delete and submit use confirm.
- Both Unit IV decks and the CSE326 JavaScript Fundamentals PDF cover functions, arrays, objects, strings and operators. Records use arrays of objects, and the code uses named functions and ordinary for loops.

## Sample logins

- Admin: admin@example.com / Admin@12345
- Creator: creator@example.com / Creator@12345
- The Demo Creator and Demo Admin buttons still sign in without a password.
- The admin can approve or reject any project saved in the same browser's database.

## Database (SQL)

Form Folio now uses a real SQL database: SQLite, running in the browser through the sql.js library (vendor folder: sql-wasm.js and sql-wasm.wasm). No server is needed, so it deploys on Vercel or GitHub Pages as plain static files.

- Four tables: users, projects, likes, notices, with PRIMARY KEY, UNIQUE (email), CHECK (role and status) and FOREIGN KEY ... ON DELETE CASCADE rules. The schema is at the top of app.js.
- Every feature reads and writes with SQL: INSERT (register, create project, like), SELECT with JOIN, WHERE, ORDER BY (gallery, search, filter, sort), UPDATE (edit, submit, review, role change), DELETE (delete project, unlike) and GROUP BY (reports, users).
- All user text goes in as ? parameters, so SQL injection is not possible. Only fixed ORDER BY words from a whitelist are added to queries.
- After every change the whole database file is saved to localStorage (saveDatabase). On the next visit openDatabase loads it, so accounts, logins and projects survive refresh and restart.
- Limit: the database lives in each visitor's own browser. An account created on one device or browser does not exist on another. A database shared by all visitors needs a server database (for example Neon, Turso or Supabase), which is the natural next step.
- Passwords are stored as PBKDF2 hash + salt, never as plain text. Creating accounts and signing in needs localhost or HTTPS (Vercel is HTTPS).

## New in this version

- Redesign: a bold neo-brutalist look with a moving ticker banner, tilted cards, hard shadows, stickers and a scroll-progress bar. Animations switch off for visitors who prefer reduced motion.
- Dark/light theme toggle. Colours are CSS custom properties; a data-theme attribute on html swaps them. The choice is saved in localStorage.
- Likes and a Saved page. Each like is a { userId, projectId } record. Signed-out visitors are sent to sign in.
- Sorting (newest, oldest, title A-Z, most liked) on the showcase and dashboard, using SQL ORDER BY.
- Creator profile pages. Click a creator name on any card to see their approved work, live-project count and likes.
- Admin Users page. Admins see every account with project counts and can change a role (not their own).
- Reports now show CSS bar charts, a total row (tfoot), approval rate and likes received. The CSV includes likes.
- Search matches are highlighted with the mark element. Editor fields show live character counters (output element).
- Semantic HTML: header, nav with a list, main, section, article, aside, figure, footer, fieldset/legend, dl, output, time, ol/ul, dialog with form method="dialog", abbr, and table caption/thead/tbody/tfoot with scope.
- Messages clear themselves; the page title changes with each page.

## Additional browser concepts

These small parts go beyond the core lecture examples so the required application features can work.

- localStorage keeps the saved SQLite database file. sessionStorage remembers the active account in each tab.
- Native dialog methods open and close project details.
- Blob and an object URL generate a downloadable CSV.
- The isolated passwordHash function uses async/await and the browser Web Crypto API for PBKDF2 password hashing. Custom accounts store the derived hash and salt.
- crypto.randomUUID generates record IDs.

## Demonstration

1. Sign in with Demo Creator and create a draft.
2. Edit it, view the details, then submit it for review.
3. Sign out and select Demo Admin. Open Review queue.
4. Reject with feedback or approve. A rejected project can be edited and resubmitted.
5. Approved work appears in Showcase. Test search and category filters.
6. View Activity for decisions and Reports for status/category totals and a CSV export.
7. Resize the window to check the responsive layout.

## Scope and storage

This is an educational browser-based prototype. Account records, notifications and project data stay in the current browser. The demo admin button and client-side checks support the classroom demonstration. A shared deployment across users would need backend authentication, authorization and database storage.

This version uses a separate browser storage key (form-folio-sql-v1) and starts with its own sample records. The previous complete project files are available separately. Custom cover uploads remain excluded. Profile pages and sorting were added in this version at the owner's request.

Automated browser checks (Chromium) covered accounts, projects, filtering, sorting, likes, profiles, review, reports, user roles, both themes and a phone-width layout, with no console errors.
