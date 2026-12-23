"""Supabase (PostgreSQL) connection manager via PostgREST with local snapshot fallback."""

from __future__ import annotations

import asyncio
import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from postgrest import SyncPostgrestClient
from postgrest.types import CountMethod

from app.config import settings

logger = logging.getLogger("twinbms.db")

TABLES = (
    "building_settings",
    "rooms",
    "devices",
    "device_logs",
    "alerts",
    "telemetry_history",
)


def _json_default(obj: Any) -> Any:
    if isinstance(obj, datetime):
        return obj.isoformat()
    return str(obj)


class SupabaseManager:
    def __init__(self) -> None:
        self.client: SyncPostgrestClient | None = None
        self.mode: str = "uninitialized"
        self.connected_uri: str = ""
        self.verified_tables: list[str] = []
        self._local_store: dict[str, list[dict[str, Any]]] = {t: [] for t in TABLES}

    def safe_endpoint_label(self) -> str:
        """Return a non-sensitive endpoint descriptor safe for API responses."""
        if self.mode == "supabase" and self.connected_uri:
            parsed = urlparse(self.connected_uri)
            host = parsed.hostname or "supabase.co"
            parts = host.split(".")
            masked = f"https://***{'.'.join(parts[-2:])}" if len(parts) >= 2 else "https://supabase"
            return f"{masked} (PostgreSQL)"
        return f"local-fallback ({settings.snapshot_path.name})"

    def _build_postgrest_client(self, url: str, key: str) -> SyncPostgrestClient:
        rest_url = f"{url.rstrip('/')}/rest/v1"
        headers: dict[str, str] = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
        }
        return SyncPostgrestClient(rest_url, headers=headers)

    async def verify_tables(self, client: SyncPostgrestClient) -> list[str]:
        """Verify all six required Supabase tables exist and are queryable."""
        verified: list[str] = []
        for table in TABLES:
            await asyncio.to_thread(
                lambda t=table: client.from_(t).select("id").limit(1).execute()
            )
            verified.append(table)
        return verified

    async def connect(self) -> None:
        """Connect to Supabase PostgREST via SUPABASE_URL + key, or fall back to local store."""
        url = settings.supabase_url
        key = settings.supabase_key
        has_real_creds = bool(
            url
            and key
            and "YOUR_PROJECT_REF" not in url
            and "YOUR_SUPABASE" not in key
            and "YOUR_SUPABASE_PROJECT_URL" not in url
        )

        if has_real_creds:
            try:
                client = self._build_postgrest_client(url, key)
                self.verified_tables = await self.verify_tables(client)
                self.client = client
                self.mode = "supabase"
                self.connected_uri = url
                logger.info(
                    "Connected to Supabase PostgreSQL (%d tables verified).",
                    len(self.verified_tables),
                )
                return
            except Exception as exc:
                if not settings.allow_local_fallback:
                    raise RuntimeError(f"Supabase connection/schema check failed: {exc}") from exc
                logger.warning(
                    "Supabase unreachable or schema not initialized (%s). Falling back to local persisted store.",
                    exc,
                )
        else:
            if not settings.allow_local_fallback:
                raise RuntimeError("Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.")
            logger.info(
                "Supabase credentials not configured in .env. Using local persisted fallback store."
            )

        self.client = None
        self.mode = "supabase-local-fallback"
        self.connected_uri = f"local://{settings.snapshot_path.name}"
        self.verified_tables = list(TABLES)
        await self._load_snapshot()

    async def _load_snapshot(self) -> None:
        path: Path = settings.snapshot_path
        if not path.exists():
            return
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
            for table in TABLES:
                rows = raw.get(table, [])
                if isinstance(rows, list):
                    self._local_store[table] = rows
            logger.info("Loaded local snapshot from %s", path)
        except Exception as exc:
            logger.error("Failed to load local snapshot from %s: %s", path, exc)
            raise

    async def save_snapshot(self) -> None:
        if self.mode != "supabase-local-fallback":
            return
        path: Path = settings.snapshot_path
        path.parent.mkdir(parents=True, exist_ok=True)
        payload: dict[str, Any] = {
            "saved_at": datetime.now(timezone.utc).isoformat(),
        }
        try:
            for table in TABLES:
                rows = self._local_store.get(table, [])
                limit = 2500 if table == "telemetry_history" else 500
                payload[table] = rows[-limit:]
            tmp_path = path.with_suffix(".tmp")
            tmp_path.write_text(json.dumps(payload, default=_json_default), encoding="utf-8")
            tmp_path.replace(path)
        except Exception as exc:
            logger.error("Failed to save local snapshot: %s", exc)
            raise

    async def close(self) -> None:
        await self.save_snapshot()

    async def count(self, table: str) -> int:
        if self.client is not None:
            try:
                res = await asyncio.to_thread(
                    lambda: self.client.from_(table).select("id", count=CountMethod.exact).limit(1).execute()  # type: ignore[union-attr]
                )
                return int(res.count or 0)
            except Exception as exc:
                logger.error("Supabase count failed on table '%s': %s", table, exc)
                raise
        return len(self._local_store.get(table, []))

    async def fetch_all(
        self,
        table: str,
        filters: dict[str, Any] | None = None,
        order_desc: str | None = None,
        limit: int | None = None,
    ) -> list[dict[str, Any]]:
        if self.client is not None:
            def _run() -> list[dict[str, Any]]:
                q = self.client.from_(table).select("*")  # type: ignore[union-attr]
                if filters:
                    for col, val in filters.items():
                        q = q.eq(col, val)
                if order_desc:
                    q = q.order(order_desc, desc=True)
                if limit is not None:
                    q = q.limit(limit)
                resp = q.execute()
                return list(resp.data or [])

            try:
                return await asyncio.to_thread(_run)
            except Exception as exc:
                logger.error("Supabase fetch_all failed on table '%s': %s", table, exc)
                raise

        rows = list(self._local_store.get(table, []))
        if filters:
            rows = [r for r in rows if all(r.get(k) == v for k, v in filters.items())]
        if order_desc:
            rows.sort(key=lambda r: str(r.get(order_desc, "")), reverse=True)
        if limit is not None:
            rows = rows[:limit]
        return [dict(r) for r in rows]

    async def fetch_one(self, table: str, filters: dict[str, Any] | None = None) -> dict[str, Any] | None:
        rows = await self.fetch_all(table, filters=filters, limit=1)
        return rows[0] if rows else None

    async def upsert_many(self, table: str, rows: list[dict[str, Any]], conflict_col: str = "id") -> None:
        if not rows:
            return
        if self.client is not None:
            clean_rows = [dict(r) for r in rows]
            try:
                await asyncio.to_thread(
                    lambda: self.client.from_(table).upsert(clean_rows, on_conflict=conflict_col).execute()  # type: ignore[union-attr]
                )
                return
            except Exception as exc:
                logger.error("Supabase upsert_many failed on table '%s': %s", table, exc)
                raise

        store = self._local_store.setdefault(table, [])
        index_by_key = {r.get(conflict_col): idx for idx, r in enumerate(store) if conflict_col in r}
        for row in rows:
            key = row.get(conflict_col)
            if key is not None and key in index_by_key:
                store[index_by_key[key]] = dict(row)
            else:
                index_by_key[key] = len(store)
                store.append(dict(row))

    async def upsert_one(self, table: str, row: dict[str, Any], conflict_col: str = "id") -> None:
        await self.upsert_many(table, [row], conflict_col=conflict_col)

    async def insert_many(self, table: str, rows: list[dict[str, Any]]) -> None:
        if not rows:
            return
        if self.client is not None:
            try:
                for i in range(0, len(rows), 500):
                    chunk = [dict(r) for r in rows[i : i + 500]]
                    await asyncio.to_thread(
                        lambda c=chunk: self.client.from_(table).insert(c).execute()  # type: ignore[union-attr]
                    )
                return
            except Exception as exc:
                logger.error("Supabase insert_many failed on table '%s': %s", table, exc)
                raise

        store = self._local_store.setdefault(table, [])
        for r in rows:
            store.append(dict(r))

    async def insert_one(self, table: str, row: dict[str, Any]) -> None:
        await self.insert_many(table, [row])

    async def update_where(
        self,
        table: str,
        match_filters: dict[str, Any],
        updates: dict[str, Any],
    ) -> int:
        if self.client is not None:
            def _run() -> int:
                q = self.client.from_(table).update(updates)  # type: ignore[union-attr]
                for col, val in match_filters.items():
                    q = q.eq(col, val)
                resp = q.execute()
                return len(resp.data or [])

            try:
                return await asyncio.to_thread(_run)
            except Exception as exc:
                logger.error("Supabase update_where failed on table '%s': %s", table, exc)
                raise

        count = 0
        for row in self._local_store.get(table, []):
            if all(row.get(k) == v for k, v in match_filters.items()):
                row.update(updates)
                count += 1
        return count

    async def delete_all(self, table: str) -> None:
        if self.client is not None:
            def _run() -> None:
                if table == "telemetry_history":
                    self.client.from_(table).delete().neq("id", -1).execute()  # type: ignore[union-attr]
                else:
                    self.client.from_(table).delete().neq("id", "__never_match__").execute()  # type: ignore[union-attr]

            try:
                await asyncio.to_thread(_run)
                return
            except Exception as exc:
                logger.error("Supabase delete_all failed on table '%s': %s", table, exc)
                raise

        self._local_store[table] = []


db_manager = SupabaseManager()
