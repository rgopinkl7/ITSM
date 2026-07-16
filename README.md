# ITSM Incident Live Dashboard

This project provides a live dashboard similar to the Logistics Planning incident summary report, driven directly by uploaded Excel data.

## Features

- Upload button for incident files (`.xlsx`, `.xls`, `.csv`)
- Local JSON data repository (`data/incidents-repository.json`)
- Auto-refresh dashboard after upload
- Live filters (Service, Assignee, Priority, State, Channel)
- KPI cards and detailed tables generated from uploaded data
- Excel column mapping with alias support (works with common ServiceNow-like exports)

## Run

1. Install dependencies:
   - `npm install`
2. Start server:
   - `npm start`
3. Open:
   - `http://localhost:3000`

## How Data Mapping Works

On upload, the backend reads the first worksheet and maps columns by aliases, for example:

- Incident Number: `number`, `incident`, `ticket number`
- Service: `service offering`, `application`
- Assignee: `assigned to`, `assignee`
- Channel: `channel`, `contact type`
- Priority, State, Category, Short Description, Opened/Resolved dates

Mapped records are stored in `data/incidents-repository.json` and served via `GET /api/data`.

## API

- `GET /api/data` - returns current repository
- `POST /api/upload` - accepts multipart form field `incidentFile` and refreshes repository
