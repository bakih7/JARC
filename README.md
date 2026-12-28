# JobHub – Project

## Included
- `frontend/`: public website, authentication pages, applicant workspace (dashboard, job search, applications & interviews, saved jobs, profile, resume upload/URL), and employer workspace (dashboard, post job, my jobs, applicants review, interview scheduling, company profile, settings, help).
- `backend/`: Node.js / Express API, MySQL schema, saved-jobs and interviews migrations, and resume file upload support.

## Project scope
Only Applicant and Employer roles/workspaces are in scope. Messaging, notifications, and Admin Workspace are excluded.

## Setup sequence
1. Install Node.js LTS, MySQL Server, and Visual Studio Code.
2. Back up any existing project/database before changing it.
3. Configure the MySQL database using `backend/database/schema.sql`. If you are upgrading an existing database, apply `backend/database/migrations/001_add_saved_jobs.sql` and `backend/database/migrations/002_add_interviews.sql` once only.
4. In `backend/`, copy `.env.example` to `.env` and enter your own local database credentials and a long JWT secret. Never share `.env`.
5. Open a terminal in `backend/` and run `npm install`.
6. Run `npm run dev` and check `http://localhost:5000/api/health`.
7. Open the `frontend/` folder in VS Code and use Live Server to open `index.html`.

Do not share your `.env` file or database passwords.
