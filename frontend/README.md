# NEXORA Express Frontend

Nuxt + Tailwind dashboard for the NEXORA parcel operations platform. It is wired to the existing Express backend routes for authentication, parcel management, agencies, users, pricing, and reporting.

## Stack

- Nuxt
- Vue 3
- Tailwind CSS
- API base: http://localhost:4000/api

## Local setup

```bash
cd frontend
npm install
npm run dev
```

Optional environment file:

```env
NUXT_PUBLIC_API_BASE=http://localhost:4000/api
```

## Backend compatibility

The app targets the existing backend endpoints:

- POST /api/auth/login
- GET /api/dashboard/stats
- GET /api/dashboard/delivery-report/export
- GET /api/parcels
- POST /api/parcels
- GET /api/agencies
- GET /api/users
- GET /api/pricing

## Production

```bash
npm run build
npm run preview
```
