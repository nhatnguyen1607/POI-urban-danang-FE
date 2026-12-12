# Danang UrbanAgent AI - Frontend

Frontend React/Vite cho Danang UrbanAgent AI.

## Cau truc chinh

```text
src/pages/dashboard/   Dashboard tong quan
src/pages/traveler/    Role khach/nguoi di choi
src/pages/business/    Role nguoi kinh doanh (se them trong update lon)
src/pages/search/      Tim kiem/semantic query
src/pages/analytics/   Metrics, t-SNE, model reports
src/components/        Component dung chung
src/utils/             API client/helper
public/                Icons/static assets
```

## Chay local

```bash
npm install
npm run dev
```


## NaviGo trip graph

Saved trips expose graph exploration, option comparison, optimization and reviewed application when the matching backend Graph API is deployed. Set `VITE_TRIP_GRAPH_ENABLED=false` before building to return to the existing itinerary UI; set `URBANAGENT_TRIP_GRAPH_ENABLED=false` on the backend as well. AI uses server-side Gemini/OpenAI configuration and explicit consent in the trip view. Never put provider API keys or Firebase Admin service accounts in Vite variables/assets.

Checks on 2026-12-12: production build and 19 unit tests pass; scoped graph/map/API lint passes. Full lint still has 98 errors/2 warnings in older pages, and bundle-size warnings remain. A fresh rendered desktop/mobile test was not performed. Media covers one curated landmark and routing/arrival times are estimates. See the backend `docs/rebuild/FUNCTIONAL_AUDIT_2026_12_12.md` for paired integration results and production limitations.
