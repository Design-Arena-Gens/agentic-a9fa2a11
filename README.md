# FireGuard QR

Mobile-first QR scanning platform for field technicians and administrators to manage fire extinguishers, inspection schedules, refills, and compliance reporting. Built with Next.js (App Router) and optimized for deployment to Vercel.

## Features

- **Technician workflow**: Login → scan QR → review/update extinguisher details → capture GPS, remarks, photos → save (with offline queue + background sync).
- **Admin dashboard**: Real-time stats, customer/site/status filters, highlighted due/expired units, inspection history, CSV/Excel export.
- **Role-based access**: Admins manage everything; technicians update inspections but cannot delete.
- **Google Sheets sync**: Each inspection upserts rows keyed by serial number, staying in lockstep with the internal database.
- **Offline ready**: Service worker caching plus an IndexedDB queue for inspections captured without connectivity.

## Tech Stack

- Next.js 16 (App Router) + React 19
- Tailwind utility classes via global styles
- NextAuth (credentials provider) + Prisma + SQLite
- React Query, React Hook Form, Zod
- `@yudiel/react-qr-scanner` for camera-based QR reading
- Google Sheets API (`googleapis`)
- XLSX & PapaParse for report exports

## Getting Started

```bash
cd agentic-app
npm install
npm run prisma:migrate -- --name init
npm run prisma:seed        # creates default admin & technician users
npm run dev
```

Default credentials:

- Admin: `admin@fireguard.io / Admin@123`
- Technician: `tech@fireguard.io / Tech@123`

## Environment Variables

Copy `.env.example` to `.env` and fill the values:

```
DATABASE_URL="file:./dev.db"
NEXTAUTH_SECRET="generate-strong-secret"
NEXTAUTH_URL="http://localhost:3000"

GOOGLE_SERVICE_ACCOUNT_EMAIL="service-account@project.iam.gserviceaccount.com"
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_SHEETS_ID="sheet-id"

DEFAULT_ADMIN_PASSWORD="Admin@123"
DEFAULT_TECH_PASSWORD="Tech@123"
```

> Grant the service account write access to the target Google Sheet. The sheet should contain (or will be initialized with) the columns described in the project requirements.

## Development Scripts

- `npm run dev` – start Next.js locally
- `npm run build` – production build
- `npm run start` – run production build
- `npm run lint` – lint with Next.js ESLint preset
- `npm run prisma:migrate -- --name <name>` – create/apply migrations
- `npm run prisma:generate` – regenerate Prisma client
- `npm run prisma:seed` – populate default users

## Google Sheets Sync

Every time an extinguisher is created or updated, the backend:

1. Ensures the sheet header row matches the required schema.
2. Looks up the row by `Serial Number`.
3. Updates the row in place or appends a new entry.

Columns: Serial Number, QR Code ID, Type, Capacity, Customer Name, Location, Status, Last Inspection Date, Next Due Date, Remarks, Scanned By, Timestamp, GPS Location.

## Deployment

1. Set the environment variables on Vercel (Project Settings → Environment Variables).
2. Use the provided command to deploy:
   ```bash
   vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-a9fa2a11
   ```
3. After deployment, verify:
   ```bash
   curl https://agentic-a9fa2a11.vercel.app
   ```
   Retry up to three times with short delays if DNS has not propagated.

## Testing Checklist

- ✅ Technician scan + inspection updates + offline queue
- ✅ Google Sheets upsert
- ✅ Admin dashboard filters + exports
- ✅ Role-based access via middleware
- ✅ Service worker registration

Feel free to extend with push notifications, native mobile wrappers, or integrations with asset management systems.
