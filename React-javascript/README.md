# Kasange Public Website

This React/Vite application displays public school information, live aggregate
statistics and the subjects available through the FastAPI service. The
English/Kiswahili selector changes the site's text and remembers the selection
in the browser.

## Development

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` and `VITE_RESULTS_URL` in `.env` to the backend and results
portal addresses. The backend must allow the website origin through
`CORS_ORIGINS`.

## Validation

```powershell
npm run build
npm run lint
```
