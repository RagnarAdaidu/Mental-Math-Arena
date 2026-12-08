# MindSprint - Mental Math Arena

A standalone dark-themed mental arithmetic game with mock authentication, leaderboards, player profiles, following, and live spectator simulations.

## Stack

- React and TypeScript
- Vite
- Tailwind CSS
- React Router
- Lucide React
- Vitest and React Testing Library

## Run

```bash
npm install
npm run dev
```

Open the URL printed by Vite, typically `http://localhost:5173`.

## Demo account

- Email: `demo@mindsprint.com`
- Password: `demo123`

## Test and build

```bash
npm test
npm run build
```

## Architecture

Backend-facing operations are centralized in `src/api/mockApi.ts`. Components do not access browser storage directly. Challenge generation and score calculations live in `src/game/utils.ts`.

All users, sessions, game history, leaderboard entries, and following relationships are persisted in localStorage through the mock API. The spectator page is a clearly simulated live experience, not a real multiplayer connection.
