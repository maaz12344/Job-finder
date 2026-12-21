# Security & Privacy

- **Password Hashing**: `bcrypt` with per-password salt.
- **JWT & Refresh Tokens**: Short-lived JWT access tokens (`HS256`) + SHA-256 hashed refresh tokens stored in PostgreSQL with rotation and revocation.
- **Role-Based Access Control (RBAC)**: Enforced via FastAPI dependencies (`require_roles(...)`) for `candidate`, `recruiter`, and `admin`.
- **Audit Logging**: Authentication and sensitive profile mutations are recorded in `audit_logs`.
- **Privacy**: Candidates can only access and modify their own profiles and data.
