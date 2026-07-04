# EMS — Education Management System

A full-stack, multi-tenant LMS + CMS for schools, colleges and universities.
One codebase ships to **web, Android and iOS** (`com.sabid.ems`) with a separate
**Django REST** backend.

```
EMS/
├── backend/    Django 5 + DRF + SimpleJWT + SQLite (swap to PostgreSQL for production)
└── frontend/   Vite + React 18 + TypeScript + Capacitor 6
```

## Highlights

- **Six roles** with distinct permissions: Student, Parent, Teacher, Management, Principal, Admin.
- **Strict institution isolation** — every row is scoped to a `School`; users pick their
  institution at login and can never see another institution's data.
- **LMS + CMS in one app**: content library (notes / assignments / syllabus / recordings /
  links, uploadable by every non-student, non-parent role), notice board with role +
  section targeting, exams with a draft → publish workflow, weekly routine, attendance
  register, admissions pipeline, and full user administration.
- Extra features: bulk attendance marking with pre-fill, attendance summary + chart,
  auto-notice on result publication, public admission-apply endpoint (no account needed),
  pinned notices with attachments, teacher "my periods" timetable, dark/light theme,
  in-app server address switcher (point the same APK at any EMS server).

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python manage.py makemigrations core
python manage.py migrate
python manage.py seed_demo          # 3 demo institutions with data for every role
python manage.py runserver 0.0.0.0:8000
```

### 2. Frontend (web)

```bash
cd frontend
npm install
npm run dev                          # http://localhost:5173
```

The app talks to `http://localhost:8000` by default. Override with a
`.env` file (`VITE_API_BASE=https://api.yourschool.in`) or at runtime from the
login screen / Profile → App settings.

### 3. Android / iOS

```bash
cd frontend
npm run build
npx cap add android    # first time only
npx cap add ios        # first time only, macOS + Xcode required
npm run android        # builds, syncs, opens Android Studio
npm run ios            # builds, syncs, opens Xcode
```

On a physical device, set the server address on the login screen to your
machine's LAN IP (e.g. `http://192.168.1.10:8000`). For plain-HTTP development
servers, uncomment `cleartext: true` in `capacitor.config.ts` and rebuild.

## Demo accounts

`seed_demo` creates three isolated institutions — **Greenfield Public School**,
**Nalanda Degree College**, **Aryabhata State University**. Password for every
account: **ems12345**.

| Role       | Username   | Email (Greenfield)          |
|------------|------------|-----------------------------|
| Admin      | admin      | admin@greenfield.demo       |
| Principal  | principal  | principal@greenfield.demo   |
| Management | office     | office@greenfield.demo      |
| Teacher    | teacher1–6 | teacher1@greenfield.demo    |
| Student    | student1–30| student1@greenfield.demo    |
| Parent     | parent1–30 | parent1@greenfield.demo     |

Swap `greenfield` for `nalanda` or `aryabhata`. Sign in to Greenfield as a
student, then to Nalanda as its admin — you'll see completely separate data.

## Permission model

| Capability                              | Student | Parent | Teacher | Management | Principal | Admin |
|-----------------------------------------|:-------:|:------:|:-------:|:----------:|:---------:|:-----:|
| View own routine / attendance / results | ✓       | ✓ (child) | ✓    | ✓          | ✓         | ✓     |
| Browse content library & notices        | ✓       | ✓      | ✓       | ✓          | ✓         | ✓     |
| Upload content                          | —       | —      | ✓       | ✓          | ✓         | ✓     |
| Mark attendance                         | —       | —      | own sections | ✓     | ✓         | ✓     |
| Enter exam marks                        | —       | —      | own subject/section, until published | ✓ | ✓ | ✓ |
| Send notices                            | —       | —      | ✓       | ✓          | ✓         | ✓     |
| Classes, sections, subjects, routine, allocation | — | —  | —       | ✓          | ✓         | ✓     |
| Publish / unpublish results             | —       | —      | —       | ✓          | ✓         | ✓     |
| Admissions pipeline                     | —       | —      | —       | ✓          | ✓         | ✓     |
| Manage user accounts                    | —       | —      | —       | —          | all except Admin | all |
| School settings                         | —       | —      | —       | —          | —         | ✓     |

Enforcement lives in `backend/core/permissions.py` and per-viewset queryset
filtering in `backend/core/views.py` — the UI hides what a role can't do, but
the API is the source of truth.

## API surface (all under `/api/`, JWT Bearer auth)

`schools/public/` · `auth/login|refresh|me|change-password/` · `school/` ·
`dashboard/` · `users/` · `students/` · `teachers/` · `parents/` · `classes/` ·
`sections/` · `subjects/` · `assignments/` · `routine/` · `attendance/`
(+`bulk_mark`, `summary`) · `exams/` (+`publish`, `unpublish`) · `results/` ·
`notices/` · `admissions/` (+`decide`, public `admissions/apply/public/`) ·
`content/`

## Production notes

- Set `EMS_SECRET_KEY`, `EMS_DEBUG=0`, `EMS_ALLOWED_HOSTS`, and
  `EMS_CORS_ALL=0` with `EMS_CORS_ORIGINS` locked to your domains.
- Switch `DATABASES` to PostgreSQL (commented template in `settings.py`).
- Serve `MEDIA_ROOT` via nginx / S3-compatible storage; run behind HTTPS
  (Capacitor WebViews require HTTPS in release builds).
- Run `python manage.py createsuperuser` for the Django admin at `/admin/`.

## Known scope & future work

- No fee/payment module yet (a natural next step for an Indian deployment —
  ₹-denominated fee heads, receipts, and reminders).
- Notifications are in-app only; push (FCM/APNs) is not wired.
- Results entry is per section+subject; CSV import/export would speed up bulk entry.
- The public admission endpoint accepts applications but has no CAPTCHA/rate limit —
  add one before exposing it on the open internet.
- Timetable clash detection (teacher double-booking) is not enforced server-side.
