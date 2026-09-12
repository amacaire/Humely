# API

## Health
- `GET /api/v1/health`

## Dashboard
- `GET /api/v1/dashboard?period=7d|30d|90d`

## Employees
- `GET /api/v1/employees`
- `POST /api/v1/employees`
- `GET /api/v1/employees/:id`
- `PATCH /api/v1/employees/:id`
- `DELETE /api/v1/employees/:id`

## Notes
These endpoints provide a real backend contract while the in-memory services are sufficient for the development and demo phase.
