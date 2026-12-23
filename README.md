# Apex TwinBMS — Smart Building Digital Twin Platform

A software-only, production-style **Digital Twin of a Smart Building** web application powered by **React + TypeScript + Three.js (React Three Fiber)**, **FastAPI**, **WebSockets**, **Supabase (PostgreSQL)**, and **scikit-learn**.

> **Simulation Notice:** All sensor readings, virtual IoT actuators, occupancy changes, and anomaly scenarios are software-simulated (`DEMO / SIMULATED DATA`) with zero physical hardware required.

---

## Key Modules Implemented

1. **Control Overview Dashboard** — Real-time building kW, daily kWh, average temperature/humidity/CO2, occupied room count, active device count, system health score, live trend charts, recent alerts, and top AI recommendations.
2. **Interactive 3D Digital Twin (`Three.js` / `@react-three/fiber` / `@react-three/drei`)** — 3-floor architectural building with central corridors, structural columns, rooftop HVAC chillers & solar array, 12 clickable rooms, animated virtual lights/AC/fans, pulsing 3D alert & fire beacons, floor isolation (`All`, `F1`, `F2`, `F3`), **Exploded View**, heatmap overlays (`Status`, `Thermal`, `Energy`, `Occupancy`), camera reset, and a live Zone Inspector drawer with direct actuator toggles.
3. **Room Management** — Search, floor/status filtering, column sorting, detailed monitoring drawer with Supabase historical charts, and editable target temperature & capacity settings.
4. **Virtual Device Control** — 48 virtual devices (Smart LEDs, VRF AC units, EC Fans, AHU HVAC dampers) with ON/OFF switches, dimmer/level sliders, AC setpoint adjustments, and a persistent Supabase audit log.
5. **Energy Analytics** — Daily, weekly, and monthly consumption curves, EUI intensity (`kWh/m²`), rooftop solar offset %, room-wise ranking, device-type share, and peak demand windows.
6. **Environment & IAQ Monitoring** — Room-wise temperature, humidity, CO2, and AQI monitoring against configurable thresholds.
7. **Occupancy Monitoring** — Occupied vs. empty rooms, floor capacity utilization, and historical hourly occupancy profile.
8. **Alerts & Incident Management** — Dynamic alerts for high temperature, CO2 surge, abnormal power draw, and simulated fire/smoke with severity filtering and acknowledgement.
9. **AI & Rule-Based Energy Optimization** — Transparently separates **Rule Engine** heuristics (idle lights/AC, over-cooling, CO2 ventilation) from **scikit-learn** `RandomForestRegressor` load prediction, `IsolationForest` anomaly detection, and 6-hour baseline vs. optimized load forecasting, with one-click action execution.
10. **Reports & Settings** — Daily, weekly, monthly, and indoor environmental reports with printable view and CSV download; configurable building profile, tariff, simulation speed, and alert thresholds.

---

## Setup & Running Locally

### 1. Database (Supabase PostgreSQL)
1. Create a free project at **https://supabase.com**.
2. Open **SQL Editor → New Query**, paste the contents of `backend/supabase_schema.sql`, and click **Run**.
3. Open **Project Settings → API** and copy:
   - **Project URL** (`SUPABASE_URL`)
   - **`service_role` secret key** (`SUPABASE_SERVICE_ROLE_KEY`)
4. Copy `backend/.env.example` to `backend/.env` and fill in your credentials:
   ```env
   SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here
   ALLOW_LOCAL_DB_FALLBACK=true
   ```
   *(If `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are left blank, the backend runs with a persisted local JSON snapshot in `backend/data/supabase_local_snapshot.json` so you can still test offline.)*

### 2. Start the Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```
API docs are available at `http://127.0.0.1:8000/docs`.

### 3. Start the Frontend (React + Vite + Three.js)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Verification Tests
Run backend integration tests:
```bash
cd backend
python -m pytest tests/test_api.py -v
```
Run frontend TypeScript & production build check:
```bash
cd frontend
npm run build
```
