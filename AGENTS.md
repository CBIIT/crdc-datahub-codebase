# Repository Guidelines

## Project Structure

- `apps/frontend` contains the React and TypeScript portal. Application code and bundled assets live in `src/` and `src/assets/`, with static files in `public/`.
- `apps/backend` serves the GraphQL API 
- `apps/authn` handles authentication
- `apps/chatbot-backend` serves the Bedrock-backed chatbot. 
- `apps/cli-uploader` CLI uploader written in Python 
- `apps/validator` validation services written in Python and keep their code in their respective `src/` directories.
- `lib/db-driver` holds shared Javascript code used by backend and authn 
- `lib/bento-common` holds shared Python code used in validation services and CLI uploader 
- `awscdk/` holds AWS CDK infrastructure code
- `utils/one_time_db_migration/` holds database maintenance scripts 

## Build and Run Locally

Run commands from the relevant app directory. Use Node 22 for frontend, Node 24 for the other Node apps, and Python 3.11 for validator and uploader to match CI.

- Node apps use `npm ci` to install locked dependencies. Run `npm start` for the frontend dev server or to launch backend or authn. Run `npm run build` in frontend to produce the Vite build and `npm run dev` in chatbot-backend to start its watch server.
- Install Python dependencies with `python -m pip install -r requirements.txt`. Use the app README and checked-in configuration examples for local settings. Keep credentials out of Git.

## Coding Style

Use two spaces, double quotes, and semicolons in JavaScript and TypeScript where Prettier is configured. Follow nearby naming patterns, including PascalCase React components and four-space indentation and snake_case names in Python. Run `npm run lint:ci` and `npm run typecheck` in frontend and chatbot-backend.

## Testing

- Run `npm run test:ci` in frontend (Vitest) and backend (Jest), or `npm test` in chatbot-backend (Vitest) and authn (Jest). Place `*.test.ts(x)` or `*.spec.ts` beside related TypeScript code where the app follows that pattern. Keep Jest `*.test.js` files in `test/`.
- Run `python -m pytest` in validator or cli-uploader. Place `test_*.py` under `src/test/` or `src/unit_test/`, respectively. CI reports coverage. Add regression tests for changed behavior.

## Commits and Pull Requests

Use short, action-oriented subjects. Recent history includes both plain subjects and scoped prefixes like `feat(feature-flags)`. Fill in the PR template’s Overview, Change Details, and Related Ticket(s), and list the checks you ran.
