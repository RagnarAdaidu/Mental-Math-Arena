# MindSprint - Mental Math Arena

A standalone mental arithmetic game with cookie-based authentication, leaderboards, player profiles, following, and backend-driven live spectator updates.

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
The frontend connects to the FastAPI backend at `http://localhost:8000` by default. Set `VITE_API_BASE_URL` to override it.

## Demo account

- Email: `demo@mindsprint.com`
- Password: `demo123`

## Test and build

```bash
npm test
npm run build
```

## Architecture

Backend-facing operations are centralized in `src/api/backendApi.ts`; `src/api/mockApi.ts` remains as a compatibility re-export for existing feature imports. Requests include credentials so the backend's HTTP-only session cookie is used. Components do not access browser storage for backend state.

The backend owns users, sessions, game history, leaderboard scores, following relationships, preferences, and challenge numbers. Live spectator state is received over the authenticated backend WebSocket.
