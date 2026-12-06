import hashlib
import os
import secrets
import sqlite3
import time
from typing import Any, List, Optional, Tuple

import libsql_client

TURSO_DATABASE_URL = os.getenv("TURSO_DATABASE_URL", "").strip()
TURSO_AUTH_TOKEN = os.getenv("TURSO_AUTH_TOKEN", "").strip()
DB_PATH = os.getenv("DB_PATH", "fpl_alpha.db")


def _using_turso() -> bool:
    return bool(TURSO_DATABASE_URL)


def _rows_to_dicts(columns: List[str], rows: Any) -> List[dict]:
    out: List[dict] = []
    for r in rows or []:
        if isinstance(r, sqlite3.Row):
            out.append(dict(r))
        elif isinstance(r, dict):
            out.append(dict(r))
        else:
            out.append({columns[i]: r[i] for i in range(min(len(columns), len(r)))})
    return out


class _DbSession:
    """Unified query wrapper supporting Turso (libsql) and local SQLite fallback."""

    def __init__(self):
        self._turso_client = None
        self._sqlite_conn = None
        if _using_turso():
            if TURSO_AUTH_TOKEN:
                self._turso_client = libsql_client.create_client_sync(
                    url=TURSO_DATABASE_URL,
                    auth_token=TURSO_AUTH_TOKEN,
                )
            else:
                self._turso_client = libsql_client.create_client_sync(url=TURSO_DATABASE_URL)
        else:
            self._sqlite_conn = sqlite3.connect(DB_PATH, check_same_thread=False)
            self._sqlite_conn.row_factory = sqlite3.Row

    def execute(self, sql: str, params: Tuple[Any, ...] = ()) -> List[dict]:
        if self._turso_client is not None:
            rs = self._turso_client.execute(sql, list(params))
            cols = list(rs.columns or [])
            return _rows_to_dicts(cols, rs.rows)
        cur = self._sqlite_conn.cursor()
        cur.execute(sql, params)
        if cur.description is None:
            return []
        cols = [d[0] for d in cur.description]
        return _rows_to_dicts(cols, cur.fetchall())

    def executescript(self, script: str) -> None:
        if self._turso_client is not None:
            statements = [s.strip() for s in script.split(";") if s.strip()]
            for stmt in statements:
                self._turso_client.execute(stmt)
            return
        self._sqlite_conn.executescript(script)

    def commit(self) -> None:
        if self._sqlite_conn is not None:
            self._sqlite_conn.commit()

    def close(self) -> None:
        if self._turso_client is not None:
            try:
                self._turso_client.close()
            except Exception:
                pass
            self._turso_client = None
        if self._sqlite_conn is not None:
            try:
                self._sqlite_conn.close()
            except Exception:
                pass
            self._sqlite_conn = None


def _ensure_column(db_sess: _DbSession, table: str, col: str, col_def: str) -> None:
    try:
        cols = db_sess.execute(f"PRAGMA table_info({table})")
        existing = {c.get("name") for c in cols}
        if col not in existing:
            db_sess.execute(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}")
            db_sess.commit()
    except Exception:
        pass


def init_db() -> None:
    db_sess = _DbSession()
    try:
        db_sess.executescript("""
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                identifier TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL DEFAULT '',
                google_sub TEXT UNIQUE,
                email TEXT,
                name TEXT,
                phone TEXT,
                fpl_team_id INTEGER,
                paid_gw INTEGER DEFAULT 0,
                created_at REAL
            );
            CREATE TABLE IF NOT EXISTS sessions (
                token TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL,
                expires_at REAL,
                created_at REAL
            );
            CREATE TABLE IF NOT EXISTS payments (
                ref_id TEXT PRIMARY KEY,
                user_id INTEGER,
                phone TEXT,
                gw INTEGER,
                amount INTEGER,
                invoice_id TEXT,
                status TEXT DEFAULT 'PENDING',
                created_at REAL
            );
            CREATE TABLE IF NOT EXISTS captain_log (
                gw INTEGER PRIMARY KEY,
                player_id INTEGER,
                player_name TEXT,
                team TEXT,
                predicted_xpts REAL,
                actual_points INTEGER,
                created_at REAL,
                settled_at REAL
            );
            CREATE TABLE IF NOT EXISTS leak_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                player_id INTEGER,
                player_name TEXT,
                status TEXT,
                source TEXT,
                raw_text TEXT,
                created_at REAL
            );
        """)
        _ensure_column(db_sess, "users", "google_sub", "TEXT")
        _ensure_column(db_sess, "users", "email", "TEXT")
        _ensure_column(db_sess, "users", "name", "TEXT")
        _ensure_column(db_sess, "users", "phone", "TEXT")
        _ensure_column(db_sess, "sessions", "expires_at", "REAL")
        db_sess.execute("CREATE INDEX IF NOT EXISTS idx_users_google_sub ON users (google_sub)")
        db_sess.execute("CREATE INDEX IF NOT EXISTS idx_users_phone ON users (phone)")
        db_sess.execute("CREATE INDEX IF NOT EXISTS idx_payments_phone_gw ON payments (phone, gw, status)")
        db_sess.commit()
    finally:
        db_sess.close()


def hash_password(password: str) -> str:
    return hashlib.sha256(("fpl_alpha_salt_" + password).encode()).hexdigest()


def _serialize_user(row: Optional[dict]) -> Optional[dict]:
    if not row:
        return None
    return {
        "id": int(row["id"]),
        "identifier": row.get("identifier") or "",
        "email": row.get("email") or "",
        "name": row.get("name") or "",
        "phone": row.get("phone") or "",
        "fpl_team_id": row.get("fpl_team_id"),
        "paid_gw": int(row.get("paid_gw") or 0),
    }


def upsert_google_user(google_sub: str, email: str, name: str = "", phone: str = "", fpl_team_id: Optional[int] = None) -> dict:
    now = time.time()
    clean_sub = (google_sub or "").strip()
    clean_email = (email or "").strip().lower()
    clean_name = (name or "").strip()
    clean_phone = (phone or "").strip()
    ident = clean_email or f"google:{clean_sub}"

    db_sess = _DbSession()
    try:
        rows = db_sess.execute("SELECT * FROM users WHERE google_sub = ?", (clean_sub,))
        if not rows and clean_email:
            rows = db_sess.execute("SELECT * FROM users WHERE lower(email) = ? OR identifier = ?", (clean_email, clean_email))

        if rows:
            user = rows[0]
            uid = int(user["id"])
            next_phone = clean_phone or (user.get("phone") or "")
            next_team = fpl_team_id if fpl_team_id is not None else user.get("fpl_team_id")
            next_name = clean_name or (user.get("name") or "")
            next_email = clean_email or (user.get("email") or "")
            db_sess.execute(
                """
                UPDATE users
                SET google_sub = COALESCE(google_sub, ?),
                    email = ?,
                    name = ?,
                    phone = ?,
                    fpl_team_id = ?
                WHERE id = ?
                """,
                (clean_sub, next_email, next_name, next_phone, next_team, uid),
            )
            db_sess.commit()
            updated = db_sess.execute("SELECT * FROM users WHERE id = ?", (uid,))
            return _serialize_user(updated[0]) or {}

        db_sess.execute(
            """
            INSERT INTO users (identifier, password_hash, google_sub, email, name, phone, fpl_team_id, paid_gw, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
            """,
            (ident, "", clean_sub, clean_email, clean_name, clean_phone, fpl_team_id, now),
        )
        db_sess.commit()
        created = db_sess.execute("SELECT * FROM users WHERE google_sub = ?", (clean_sub,))
        return _serialize_user(created[0]) or {}
    finally:
        db_sess.close()


def create_session(user_id: int, ttl_sec: int = 86400 * 14) -> Tuple[str, float]:
    now = time.time()
    expires_at = now + max(300, int(ttl_sec))
    token = secrets.token_hex(24)
    db_sess = _DbSession()
    try:
        db_sess.execute("DELETE FROM sessions WHERE expires_at IS NOT NULL AND expires_at < ?", (now,))
        db_sess.execute(
            "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
            (token, int(user_id), expires_at, now),
        )
        db_sess.commit()
        return token, expires_at
    finally:
        db_sess.close()


def delete_session(token: Optional[str]) -> None:
    if not token:
        return
    db_sess = _DbSession()
    try:
        db_sess.execute("DELETE FROM sessions WHERE token = ?", (token.strip(),))
        db_sess.commit()
    finally:
        db_sess.close()


def get_user_by_token(token: Optional[str]) -> Optional[dict]:
    if not token:
        return None
    now = time.time()
    db_sess = _DbSession()
    try:
        rows = db_sess.execute(
            """
            SELECT u.*
            FROM users u
            JOIN sessions s ON s.user_id = u.id
            WHERE s.token = ? AND (s.expires_at IS NULL OR s.expires_at > ?)
            """,
            (token.strip(), now),
        )
        if not rows:
            return None
        return _serialize_user(rows[0])
    finally:
        db_sess.close()


def get_user_by_id(user_id: int) -> Optional[dict]:
    db_sess = _DbSession()
    try:
        rows = db_sess.execute("SELECT * FROM users WHERE id = ?", (int(user_id),))
        return _serialize_user(rows[0]) if rows else None
    finally:
        db_sess.close()


def update_user_profile(user_id: int, phone: Optional[str] = None, fpl_team_id: Optional[int] = None) -> Optional[dict]:
    db_sess = _DbSession()
    try:
        rows = db_sess.execute("SELECT * FROM users WHERE id = ?", (int(user_id),))
        if not rows:
            return None
        current = rows[0]
        next_phone = phone.strip() if phone is not None else (current.get("phone") or "")
        next_team = fpl_team_id if fpl_team_id is not None else current.get("fpl_team_id")
        db_sess.execute(
            "UPDATE users SET phone = ?, fpl_team_id = ? WHERE id = ?",
            (next_phone, next_team, int(user_id)),
        )
        db_sess.commit()
        updated = db_sess.execute("SELECT * FROM users WHERE id = ?", (int(user_id),))
        return _serialize_user(updated[0]) if updated else None
    finally:
        db_sess.close()


def register_user(identifier: str, password: str, fpl_team_id: Optional[int] = None) -> dict:
    clean_id = identifier.strip().lower()
    db_sess = _DbSession()
    try:
        existing = db_sess.execute("SELECT id FROM users WHERE identifier = ?", (clean_id,))
        if existing:
            return {"ok": False, "error": "Account already exists. Please log in instead."}
        now = time.time()
        db_sess.execute(
            "INSERT INTO users (identifier, password_hash, email, fpl_team_id, paid_gw, created_at) VALUES (?, ?, ?, ?, 0, ?)",
            (clean_id, hash_password(password), clean_id if "@" in clean_id else "", fpl_team_id, now),
        )
        db_sess.commit()
        created = db_sess.execute("SELECT * FROM users WHERE identifier = ?", (clean_id,))
        user = created[0]
        uid = int(user["id"])
        token, _ = create_session(uid)
        return {"ok": True, "token": token, "user": _serialize_user(user)}
    finally:
        db_sess.close()


def login_user(identifier: str, password: str) -> dict:
    clean_id = identifier.strip().lower()
    pw_hash = hash_password(password)
    db_sess = _DbSession()
    try:
        rows = db_sess.execute(
            "SELECT * FROM users WHERE identifier = ? AND password_hash = ?",
            (clean_id, pw_hash),
        )
        if not rows:
            return {"ok": False, "error": "Invalid email or password."}
        user = rows[0]
        uid = int(user["id"])
        token, _ = create_session(uid)
        return {"ok": True, "token": token, "user": _serialize_user(user)}
    finally:
        db_sess.close()


def save_team_id(user_id: int, fpl_team_id: int) -> None:
    update_user_profile(user_id, fpl_team_id=int(fpl_team_id))


def record_payment(ref_id: str, user_id: Optional[int], phone: str, gw: int, amount: int, invoice_id: str = "") -> None:
    db_sess = _DbSession()
    try:
        db_sess.execute("DELETE FROM payments WHERE ref_id = ?", (ref_id,))
        db_sess.execute(
            """
            INSERT INTO payments (ref_id, user_id, phone, gw, amount, invoice_id, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'PENDING', ?)
            """,
            (ref_id, user_id, phone, int(gw), int(amount), invoice_id, time.time()),
        )
        db_sess.commit()
    finally:
        db_sess.close()


def mark_payment_paid(ref_id: str, user_id: Optional[int] = None) -> Optional[dict]:
    db_sess = _DbSession()
    try:
        rows = db_sess.execute("SELECT * FROM payments WHERE ref_id = ?", (ref_id,))
        if not rows:
            return None
        pay = dict(rows[0])
        target_uid = user_id if user_id is not None else pay.get("user_id")
        db_sess.execute(
            "UPDATE payments SET status = 'PAID', user_id = COALESCE(user_id, ?) WHERE ref_id = ?",
            (target_uid, ref_id),
        )
        if target_uid:
            u_rows = db_sess.execute("SELECT paid_gw FROM users WHERE id = ?", (int(target_uid),))
            cur_paid_gw = int((u_rows[0] or {}).get("paid_gw") or 0) if u_rows else 0
            next_paid_gw = max(cur_paid_gw, int(pay.get("gw") or 0))
            db_sess.execute("UPDATE users SET paid_gw = ? WHERE id = ?", (next_paid_gw, int(target_uid)))
        db_sess.commit()
        pay["status"] = "PAID"
        pay["user_id"] = target_uid
        return pay
    finally:
        db_sess.close()


def has_paid_gw_for_phone(phone_254: str, target_gw: int) -> bool:
    if not phone_254:
        return False
    db_sess = _DbSession()
    try:
        rows = db_sess.execute(
            "SELECT gw FROM payments WHERE phone = ? AND status = 'PAID' AND gw >= ? LIMIT 1",
            (phone_254.strip(), int(target_gw)),
        )
        return bool(rows)
    finally:
        db_sess.close()


def check_access(token: Optional[str], ref_id: Optional[str], target_gw: int) -> bool:
    user = get_user_by_token(token)
    if user and int(user.get("paid_gw") or 0) >= int(target_gw):
        return True
    if ref_id:
        db_sess = _DbSession()
        try:
            rows = db_sess.execute(
                "SELECT gw FROM payments WHERE ref_id = ? AND status = 'PAID'",
                (ref_id.strip(),),
            )
            if rows and int((rows[0] or {}).get("gw") or 0) >= int(target_gw):
                return True
        finally:
            db_sess.close()
    return False


# ---- Captain accuracy log ----------------------------------------------------
def log_captain_pick(gw: int, player_id: int, name: str, team: str, xpts: float) -> None:
    db_sess = _DbSession()
    try:
        existing = db_sess.execute("SELECT actual_points FROM captain_log WHERE gw = ?", (int(gw),))
        if existing:
            if existing[0].get("actual_points") is None:
                db_sess.execute(
                    """
                    UPDATE captain_log
                    SET player_id = ?, player_name = ?, team = ?, predicted_xpts = ?
                    WHERE gw = ? AND actual_points IS NULL
                    """,
                    (int(player_id), str(name), str(team), float(xpts), int(gw)),
                )
        else:
            db_sess.execute(
                """
                INSERT INTO captain_log (gw, player_id, player_name, team, predicted_xpts, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (int(gw), int(player_id), str(name), str(team), float(xpts), time.time()),
            )
        db_sess.commit()
    finally:
        db_sess.close()


def pending_captain_picks() -> list:
    db_sess = _DbSession()
    try:
        return db_sess.execute("SELECT gw, player_id FROM captain_log WHERE actual_points IS NULL")
    finally:
        db_sess.close()


def settle_captain(gw: int, points: int) -> None:
    db_sess = _DbSession()
    try:
        db_sess.execute(
            "UPDATE captain_log SET actual_points = ?, settled_at = ? WHERE gw = ? AND actual_points IS NULL",
            (int(points), time.time(), int(gw)),
        )
        db_sess.commit()
    finally:
        db_sess.close()


def recent_captain_log(limit: int = 12) -> list:
    db_sess = _DbSession()
    try:
        return db_sess.execute(
            "SELECT gw, player_name, team, predicted_xpts, actual_points FROM captain_log ORDER BY gw DESC LIMIT ?",
            (int(limit),),
        )
    finally:
        db_sess.close()