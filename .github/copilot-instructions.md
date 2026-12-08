# MindSprint workspace instructions

- [x] Verify that the copilot-instructions.md file in the .github directory is created.
- [x] Clarify Project Requirements
- [x] Scaffold the Project
- [x] Customize the Project
- [x] Install Required Extensions
- [x] Compile the Project
- [x] Create and Run Task
- [x] Launch the Project
- [x] Ensure Documentation is Complete

## Project

Build a complete standalone MindSprint – Mental Math Arena React application with React, TypeScript, Vite, Tailwind CSS, React Router, Lucide React, Vitest, and React Testing Library.

## Architecture

- Centralize every backend-facing operation in `src/api/mockApi.ts`.
- Components and hooks must not access `localStorage` directly.
- Keep game calculations in pure utilities.
- Use feature-based folders and reusable shared components.
- Persist mock users, sessions, histories, leaderboard scores, and following relationships through the mock API.

## Quality

- TypeScript only, with no `any`.
- Responsive dark gaming UI.
- Meaningful unit, component, and integration tests.
- Run tests and a production build before completion.
