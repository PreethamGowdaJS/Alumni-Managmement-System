# 🎓 REVA ALUMNI CONNECT
### Alumni Management System | Connecting Graduates, Building Futures

<p align="center">
  A centralized, secure and scalable web-based Alumni Management System designed to connect universities, alumni, current students and administrators through one integrated platform.
</p>

---

## 🌟 Overview

**REVA Alumni Connect** is a web-based Alumni Management System designed to simplify how educational institutions manage alumni information, maintain professional connections, organize events and create career opportunities.

Traditional alumni information is often scattered across spreadsheets, paper records and separate communication channels. This makes it difficult for institutions to maintain accurate records and establish long-term relationships with graduates.

Our platform provides a centralized system where alumni can maintain their professional profiles, students can discover experienced graduates, administrators can manage alumni records, and the university community can participate in events and career activities.

The system focuses on:

- 🎓 Alumni management and verification
- 👥 Student and alumni connectivity
- 🔐 Secure authentication and role-based access
- 📅 Event management and registrations
- 💼 Job opportunities and applications
- 🤝 Alumni mentorship
- 📢 University announcements
- 📊 Centralized institutional management

---

## 🎯 Problem Statement

Institutions often lack a centralized system for maintaining alumni information and communicating with former students.

### Major Challenges

- Alumni information is scattered across spreadsheets and documents.
- Updating alumni records is slow and error-prone.
- Communication with former students is limited or inconsistent.
- Institutions face difficulties tracking graduate achievements.
- Current students lack easy access to alumni mentors.
- Job and internship opportunities are not shared systematically.
- Manual record management consumes administrative time.

### 💡 Proposed Solution

REVA Alumni Connect provides a centralized web application that organizes alumni records, enables secure access, supports communication and creates opportunities for professional networking.

---

## 🚀 Key Features

### 1. 📊 Dashboard

A centralized dashboard that presents important institutional information.

- Total registered users
- Total approved alumni
- Total students
- Upcoming events
- Active job opportunities
- Recent alumni activity
- Administrative statistics

### 2. 🎓 Alumni Management

A centralized alumni directory for managing graduate information.

- Alumni registration
- Professional profile management
- Alumni verification and approval
- Department-based filtering
- Graduation-year filtering
- Company and location search
- Profile updates
- Controlled record management

### 3. 👥 Student Management

A student management module that supports student profiles and alumni discovery.

- Student profile management
- Student information retrieval
- Role-based access
- Alumni discovery
- Professional networking

### 4. 📅 Event Management

A centralized platform for organizing university events.

- Alumni reunions
- Workshops
- Webinars
- Networking sessions
- Event creation and publishing
- Event registration
- Registration cancellation
- Attendance management
- Event capacity management

### 5. 💼 Job Opportunities

A career opportunity platform connecting students and alumni.

- Job postings
- Internship opportunities
- Company information
- Job descriptions
- Location-based filtering
- Employment-type filtering
- Job application management
- Application status tracking
- Administrative job approval

### 6. 🤝 Mentorship System

A platform that connects students with experienced alumni.

- Discover alumni mentors
- Submit mentorship requests
- Accept or reject requests
- Track mentorship status
- Support professional guidance
- Secure mentorship communication records

### 7. 📢 Announcements

A centralized communication module.

- University announcements
- Career updates
- Event announcements
- Institutional notifications
- Announcement publishing
- Administrative announcement management

### 8. 🔐 Authentication and Security

Secure access management for different user categories.

- User registration
- Login and logout
- Email verification
- Password recovery
- Session management
- Role-based access control
- Row Level Security
- Administrative authorization

---

## 🏗️ System Architecture

The application uses a Vanilla JavaScript frontend, reusable backend service modules and the Supabase platform.

### Architecture Diagram

```mermaid
flowchart TD
    A[Students / Alumni / Admin] --> B[Web Application]

    B --> C[HTML5 + CSS3 + Vanilla JavaScript]

    C --> D[Supabase JavaScript Client]

    D --> E[Authentication]
    D --> F[PostgREST / RPC]
    D --> G[Supabase Edge Functions]
    D --> H[Supabase Storage]

    F --> I[PostgreSQL Database]
    G --> I
    E --> J[Supabase Auth]

    I --> K[Row Level Security]
    K --> L[Profiles and Roles]
    K --> M[Alumni Management]
    K --> N[Events and Registrations]
    K --> O[Jobs and Applications]
    K --> P[Mentorship]
    K --> Q[Announcements and Audit Logs]
```

### Architecture Components

| Component | Responsibility |
|---|---|
| Frontend | User interface and interactions |
| Backend Services | Reusable business logic and data operations |
| Supabase Client | Database and authentication communication |
| Supabase Auth | Identity and authentication |
| Edge Functions | Protected server-side operations |
| PostgreSQL | Persistent database storage |
| RLS | Row-level database authorization |
| Supabase Storage | File and image storage |

**Note:** The backend service modules are not a separate Express HTTP server. Browser-compatible operations use the Supabase client under RLS, while privileged operations are handled through protected server-side functions.

---

## 🛠️ Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| HTML5 | Web page structure |
| CSS3 | Styling and responsive design |
| JavaScript | Frontend functionality |
| Vite | Development server and build tool |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| JavaScript ES Modules | Reusable backend services |
| Supabase JavaScript SDK | Database integration |
| TypeScript / Deno | Supabase Edge Functions |

### Database and Cloud Services

| Technology | Purpose |
|---|---|
| Supabase | Backend-as-a-Service platform |
| PostgreSQL | Relational database |
| Supabase Auth | Authentication |
| Row Level Security | Database authorization |
| Supabase Storage | File storage |
| SQL Migrations | Database schema management |

### Development Tools

- 💻 Visual Studio Code
- 🚀 Google Antigravity
- 🐙 Git and GitHub
- 📦 npm
- 🌐 Vite
- 🗄️ Supabase Dashboard

---

## 🗄️ Database Design

The system uses **Supabase PostgreSQL** with a structured relational database schema.

The project contains 11 application tables.

| No. | Table | Purpose |
|---:|---|---|
| 1 | `profiles` | User profile information |
| 2 | `user_roles` | User role management |
| 3 | `departments` | University department details |
| 4 | `alumni_profiles` | Alumni academic and professional details |
| 5 | `events` | University and alumni events |
| 6 | `event_registrations` | Event participation records |
| 7 | `job_posts` | Job and internship opportunities |
| 8 | `job_applications` | Job application records |
| 9 | `mentorship_requests` | Student-alumni mentorship |
| 10 | `announcements` | Institutional announcements |
| 11 | `audit_logs` | Administrative activity tracking |

### 🔗 Database Relationships

- Profiles are linked to Supabase authentication identities.
- User roles are associated with registered profiles.
- Alumni profiles are linked to departments.
- Events are linked to their organizers.
- Event registrations connect users with events.
- Job applications connect applicants with job postings.
- Mentorship requests connect students with alumni.
- Audit logs record important administrative actions.

### Database Management

- 12 numbered SQL migration files.
- Primary keys and foreign keys.
- Unique constraints.
- Data validation.
- Database indexes.
- PostgreSQL functions and triggers.
- Row Level Security policies.
- Initial sample data using `seed.sql`.

---

## 📁 Project Folder Structure

The repository is organized into frontend, backend, database, testing and documentation modules.

```text
REVA-ALUMNI-CONNECT/
│
├── 📄 index.html
├── 📄 script.js
├── 📄 style.css
│
├── 📁 src/
│   │
│   ├── 📁 css/
│   │   └── 📄 styles.css
│   │
│   └── 📁 js/
│       ├── 📄 app.js
│       ├── 📄 supabaseClient.js
│       ├── 📄 auth.js
│       ├── 📄 dashboard.js
│       ├── 📄 alumni.js
│       ├── 📄 students.js
│       ├── 📄 events.js
│       ├── 📄 jobs.js
│       ├── 📄 mentorship.js
│       ├── 📄 announcements.js
│       ├── 📄 admin.js
│       └── 📄 utils.js
│
├── 📁 backend/
│   │
│   ├── 📄 package.json
│   │
│   ├── 📁 services/
│   │   ├── 📄 supabaseClient.mjs
│   │   ├── 📄 authService.mjs
│   │   ├── 📄 alumniService.mjs
│   │   ├── 📄 eventService.mjs
│   │   ├── 📄 jobService.mjs
│   │   ├── 📄 mentorshipService.mjs
│   │   ├── 📄 announcementService.mjs
│   │   ├── 📄 adminService.mjs
│   │   ├── 📄 storageService.mjs
│   │   └── 📄 index.mjs
│   │
│   ├── 📁 validation/
│   │   └── 📄 validators.mjs
│   │
│   ├── 📁 tests/
│   │   ├── 📄 sql_tests.sql
│   │   ├── 📄 supabase_integration.test.mjs
│   │   └── 📄 validation_and_schema.test.mjs
│   │
│   └── 📁 documentation/
│       └── 📄 FRONTEND_INTEGRATION_GUIDE.md
│
├── 📁 supabase/
│   │
│   ├── 📄 config.toml
│   ├── 📄 seed.sql
│   │
│   ├── 📁 migrations/
│   │   ├── 📄 001_initial_schema.sql
│   │   ├── 📄 002_auth_and_roles.sql
│   │   ├── 📄 003_alumni_management.sql
│   │   ├── 📄 004_events.sql
│   │   ├── 📄 005_jobs.sql
│   │   ├── 📄 006_mentorship.sql
│   │   ├── 📄 007_announcements_and_logs.sql
│   │   ├── 📄 008_rls_policies.sql
│   │   ├── 📄 009_indexes.sql
│   │   ├── 📄 010_functions_and_triggers.sql
│   │   ├── 📄 011_storage_policies.sql
│   │   └── 📄 012_views_and_statistics.sql
│   │
│   └── 📁 functions/
│       ├── 📁 _shared/
│       │   ├── 📄 auth.ts
│       │   ├── 📄 cors.ts
│       │   └── 📄 response.ts
│       │
│       ├── 📁 admin-management/
│       │   └── 📄 index.ts
│       │
│       ├── 📁 alumni-verification/
│       │   └── 📄 index.ts
│       │
│       └── 📁 notification-service/
│           └── 📄 index.ts
│
├── 📁 tests/
│   └── 📄 frontend_integration.test.mjs
│
├── 📁 public/
│   └── Static assets, if configured
│
├── 📄 package.json
├── 📄 package-lock.json
├── 📄 vite.config.js
├── 📄 .env.example
├── 📄 .gitignore
│
├── 📄 README.md
├── 📄 BACKEND_README.md
├── 📄 DATABASE_SCHEMA.md
├── 📄 API_DOCUMENTATION.md
├── 📄 SECURITY_DOCUMENTATION.md
├── 📄 SETUP_GUIDE.md
└── 📄 TEST_REPORT.md
```

---

## ⚙️ Installation and Setup

Follow these steps to run the project locally.

### 1. Clone the Repository

```bash
git clone https://github.com/PreethamGowdaJS/Alumni-Managmement-System.git
```

### 2. Navigate to the Project

```bash
cd Alumni-Managmement-System
```

### 3. Select the Integration Branch

```bash
git checkout integration
```

### 4. Install Dependencies

```bash
npm install
```

### 5. Configure Environment Variables

Create a `.env.local` file in the project root.

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Obtain these values from:

Supabase Dashboard → Project Settings → API Keys.

The publishable key must belong to the correct Supabase project.

**Never place service-role keys, secret API keys or database passwords in frontend environment variables.**

### 6. Start the Development Server

```bash
npm run dev
```

Vite will display a local development URL, usually:

```text
http://localhost:5173/
```

Open the URL in your browser.

---

## 🧪 Testing

The project includes frontend and backend automated tests.

### Run All Configured Tests

```bash
npm test
```

### Run Frontend Tests

```bash
npm run test:frontend
```

### Run Backend Tests

```bash
npm run test:backend
```

### Build for Production

```bash
npm run build
```

### Preview the Production Build

```bash
npm run preview
```

### Testing Areas

| Testing Area | Description |
|---|---|
| Frontend validation | Input validation and frontend structure |
| Backend validation | Data and business-rule validation |
| Database schema | Migration and table verification |
| Security | RLS and authorization checks |
| Authentication | Login and registration |
| Integration | Frontend and Supabase communication |
| Production build | Vite compilation and build output |

**Important:** Automated local tests and live Supabase integration tests are separate. A skipped live integration test must not be reported as passed.

---

## 🔐 Security Features

Security is an important part of the REVA Alumni Connect architecture.

### Row Level Security (RLS)

RLS policies restrict database operations according to the authenticated user's identity and permissions.

### Role-Based Access Control

The platform supports three primary user roles:

| Role | Responsibilities |
|---|---|
| Student | Browse alumni, register for events, apply for jobs and request mentorship |
| Alumni | Manage professional profile, share opportunities and mentor students |
| Admin | Manage users, approve alumni, manage events and moderate jobs |

### Additional Security Measures

- Supabase-managed authentication.
- Protected administrative operations.
- User-specific data access.
- Input validation.
- Secure database functions.
- Restricted file access.
- Audit logging.
- Protection against unauthorized role changes.
- Secure handling of environment variables.

---

## 🌐 Supabase Project Configuration

**Database provider:** Supabase

**Project Reference:**

```text
jyffelcbhsrbesxhqlaq
```

**Project URL:**

```text
https://jyffelcbhsrbesxhqlaq.supabase.co
```

### Database Setup Status

According to the project database setup report:

- ✅ 12 SQL migrations applied (001–012).
- ✅ 11 application tables created.
- ✅ Row Level Security enabled.
- ✅ Database policies configured.
- ✅ Sample data inserted using `seed.sql`.

Live application connectivity and authorization should be verified independently after configuring the correct project credentials.

---

## 👥 User Roles and System Workflow

### Student Workflow

1. Register an account.
2. Log in securely.
3. Explore approved alumni profiles.
4. Discover career opportunities.
5. Register for university events.
6. Request alumni mentorship.

### Alumni Workflow

1. Create an account.
2. Submit alumni registration information.
3. Complete verification.
4. Maintain professional profile information.
5. Explore and participate in events.
6. Share job opportunities.
7. Provide mentorship to students.

### Administrator Workflow

1. Access the protected administration module.
2. Manage users and departments.
3. Verify alumni applications.
4. Create and manage events.
5. Approve or reject job opportunities.
6. Publish announcements.
7. Monitor institutional activity.

---

## 👨‍💻 Development Workflow

The team uses Git and GitHub for collaboration.

### Main Branches

| Branch | Purpose |
|---|---|
| `main` | Main project branch |
| `backend-work` | Backend development |
| `integration` | Combined frontend and backend development |

### Git Commands

Get the latest changes:

```bash
git pull origin integration
```

Check the current branch:

```bash
git branch --show-current
```

Check changes:

```bash
git status
```

Stage changes:

```bash
git add .
```

Commit changes:

```bash
git commit -m "Describe your changes"
```

Push changes:

```bash
git push origin integration
```

---

## 📈 Future Enhancements

The project can be extended with additional features:

- 📧 Automated email notifications.
- 📱 Dedicated mobile application.
- 📊 Advanced alumni analytics.
- 🌍 Global alumni networking.
- 🎯 AI-powered mentor recommendations.
- 🔔 Real-time notifications.
- 💳 Alumni donation management.
- 🏆 Alumni achievements and recognition.
- 📅 Advanced reunion management.
- 📄 Resume and document management.

These are proposed enhancements and are not claimed as completed features.

---

## 🎓 Project Benefits

### For Universities
- Centralized alumni information.
- Better communication with graduates.
- Efficient administrative management.
- Improved institutional engagement.

### For Alumni
- Professional networking.
- Career opportunities.
- Alumni community participation.
- Mentorship opportunities.

### For Students
- Access to experienced alumni.
- Career guidance.
- Job and internship discovery.
- Professional development.

---

## 👨‍👩‍👧‍👦 Team Members
**Team Members**
Devika N Y - R25EF070
Ganashree C A -R25EF086
Mubashireen - R25EF155
Preetham Gowda J S - R25EF200

**Project:** REVA Alumni Connect

**Institution:** REVA University

**Department:** Computer Science and Engineering

**Project Category:** Web Development

**Repository:** [Alumni Management System – GitHub](https://github.com/PreethamGowdaJS/Alumni-Managmement-System)

---

## 📜 License

This project is developed for academic and hackathon purposes.

A formal open-source license can be added if the project is intended for public distribution.

---

## ❤️ Acknowledgement

We thank REVA University, our faculty members and our team for their guidance and support throughout the development of this project.

**REVA Alumni Connect – Connecting Graduates, Building Futures.**

⭐ If you find this project useful, consider giving the repository a star on GitHub.
