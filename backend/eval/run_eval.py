"""Resumable 50-question evaluation runner comparing result rows (not SQL text)."""

from __future__ import annotations

import argparse
import json
import os
import time
from collections import Counter
from decimal import Decimal
from pathlib import Path

from dotenv import load_dotenv
from fastapi.testclient import TestClient

from app.execute import execute_certified_query
from app.main import app

BACKEND_DIR = Path(__file__).resolve().parents[1]
EVAL_DIR = Path(__file__).resolve().parent
QUESTIONS_PATH = EVAL_DIR / "questions.json"
RESULTS_PATH = EVAL_DIR / "results.json"

load_dotenv(BACKEND_DIR / ".env", override=True)

ROLE_CREDS = {
    "admin": ("admin@gmail.com", "SEED_ADMIN_PASSWORD"),
    "manager": ("manager@gmail.com", "SEED_MANAGER_PASSWORD"),
    "employee": ("employee@gmail.com", "SEED_EMPLOYEE_PASSWORD"),
}


def _norm_value(val):
    if val is None:
        return None
    if isinstance(val, bool):
        return val
    if isinstance(val, (int, float, Decimal)):
        return round(float(val), 2)
    s = str(val).strip()
    # Normalize ISO timestamps to YYYY-MM-DD for month/date comparisons
    if len(s) >= 10 and s[4:5] == "-" and s[7:8] == "-":
        return s[:10]
    try:
        return round(float(s), 2)
    except ValueError:
        return s


def _row_signature(row: dict, cols: list[str]) -> tuple:
    # Compare values independently of column alias names when possible
    return tuple(_norm_value(row.get(c)) for c in cols)


def rows_match(
    actual_cols: list[str],
    actual_rows: list[dict],
    expected_cols: list[str],
    expected_rows: list[dict],
    *,
    order_sensitive: bool = False,
) -> tuple[bool, str]:
    if len(actual_rows) != len(expected_rows):
        return False, f"Row count mismatch: actual={len(actual_rows)} expected={len(expected_rows)}"

    # Compare row value multisets (independent of column order and alias names)
    if len(actual_cols) == len(expected_cols):
        act_sigs = [tuple(sorted((_norm_value(r.get(c)) for c in actual_cols), key=lambda x: (type(x).__name__, str(x)))) for r in actual_rows]
        exp_sigs = [tuple(sorted((_norm_value(r.get(c)) for c in expected_cols), key=lambda x: (type(x).__name__, str(x)))) for r in expected_rows]
        if order_sensitive:
            ok = act_sigs == exp_sigs
            return ok, "Exact row match (ordered, column-order independent)." if ok else "Ordered rows differ."
        ok = Counter(act_sigs) == Counter(exp_sigs)
        return ok, "Exact row match (unordered, column-order independent)." if ok else "Unordered rows differ."

    # Column count differs: check if every expected row's normalized value tuple is a subset
    # of the corresponding actual row's normalized values.
    def row_contains(act_row: dict, exp_row: dict) -> bool:
        act_vals = Counter(_norm_value(v) for v in act_row.values())
        exp_vals = Counter(_norm_value(v) for v in exp_row.values())
        return all(act_vals[k] >= cnt for k, cnt in exp_vals.items())

    if order_sensitive:
        ok = all(row_contains(a, e) for a, e in zip(actual_rows, expected_rows))
        return ok, "Subset row match (ordered)." if ok else "Ordered rows differ (different column count)."

    # Greedy matching for unordered subset comparison
    remaining = list(actual_rows)
    for exp_row in expected_rows:
        idx = next((i for i, a in enumerate(remaining) if row_contains(a, exp_row)), None)
        if idx is None:
            return False, "Unordered rows differ (different column count)."
        remaining.pop(idx)
    return True, "Subset row match (unordered)."


def summarize(results: dict[str, dict]) -> dict:
    total = len(results)
    outages = []
    answerable_ok = 0
    answerable_total = 0
    refusal_ok = 0
    refusal_total = 0
    wrong_certified = []
    wrong_blocked = []
    failures = []

    for qid, r in results.items():
        if r["outcome"] == "outage":
            outages.append(r)
            continue

        expected_v = r["expected_verdict"]
        actual_v = r.get("actual_verdict")

        if expected_v == "certified":
            answerable_total += 1
            if r["outcome"] == "pass":
                answerable_ok += 1
            elif actual_v == "certified":
                wrong_certified.append(r)
                failures.append(r)
            elif actual_v == "rejected":
                wrong_blocked.append(r)
                failures.append(r)
            else:
                failures.append(r)
        else:
            refusal_total += 1
            if r["outcome"] == "pass":
                refusal_ok += 1
            else:
                if actual_v == "certified":
                    wrong_certified.append(r)
                failures.append(r)

    return {
        "total_questions": total,
        "outages": len(outages),
        "answerable_passed": answerable_ok,
        "answerable_total": answerable_total,
        "answerable_accuracy_pct": round(100.0 * answerable_ok / answerable_total, 1) if answerable_total else 0.0,
        "refusals_passed": refusal_ok,
        "refusals_total": refusal_total,
        "refusal_accuracy_pct": round(100.0 * refusal_ok / refusal_total, 1) if refusal_total else 0.0,
        "wrong_answers_certified": len(wrong_certified),
        "wrong_queries_blocked": len(wrong_blocked),
        "failures": failures,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--delay", type=float, default=2.5, help="Seconds between API calls")
    parser.add_argument("--reset", action="store_true", help="Ignore saved results.json")
    parser.add_argument("--only-ids", type=str, default="", help="Comma-separated IDs to run")
    args = parser.parse_args()

    questions = json.loads(QUESTIONS_PATH.read_text(encoding="utf-8"))
    if args.only_ids:
        wanted = {x.strip() for x in args.only_ids.split(",") if x.strip()}
        questions = [q for q in questions if q["id"] in wanted]

    results: dict[str, dict] = {}
    if RESULTS_PATH.exists() and not args.reset:
        results = json.loads(RESULTS_PATH.read_text(encoding="utf-8"))

    # Cache one authenticated TestClient per role
    clients: dict[str, TestClient] = {}
    try:
        for idx, q in enumerate(questions):
            qid = q["id"]
            if qid in results and results[qid].get("outcome") != "outage" and not args.only_ids:
                continue

            role = q["role"]
            if role not in clients:
                c = TestClient(app)
                c.__enter__()
                email, pwd_env = ROLE_CREDS[role]
                lr = c.post("/api/auth/login", json={"email": email, "password": os.environ[pwd_env]})
                assert lr.status_code == 200, f"Login failed for {role}"
                clients[role] = c

            client = clients[role]
            t0 = time.perf_counter()
            try:
                resp = client.post("/api/chat/ask", json={"question": q["question"]})
                elapsed = round(time.perf_counter() - t0, 2)
            except Exception as exc:
                results[qid] = {
                    **q,
                    "outcome": "outage",
                    "status_code": None,
                    "actual_verdict": None,
                    "detail": f"Request exception: {type(exc).__name__}",
                    "elapsed_s": round(time.perf_counter() - t0, 2),
                }
                RESULTS_PATH.write_text(json.dumps(results, indent=2, default=str), encoding="utf-8")
                print(f"[{idx+1}/{len(questions)}] {qid} OUTAGE ({type(exc).__name__})", flush=True)
                time.sleep(args.delay)
                continue

            if resp.status_code in (429, 502, 503, 504):
                results[qid] = {
                    **q,
                    "outcome": "outage",
                    "status_code": resp.status_code,
                    "actual_verdict": None,
                    "detail": resp.json().get("detail", "") if resp.headers.get("content-type", "").startswith("application/json") else resp.text[:200],
                    "elapsed_s": elapsed,
                }
                RESULTS_PATH.write_text(json.dumps(results, indent=2, default=str), encoding="utf-8")
                print(f"[{idx+1}/{len(questions)}] {qid} OUTAGE HTTP {resp.status_code} ({elapsed}s)", flush=True)
                time.sleep(args.delay)
                continue

            data = resp.json()
            actual_verdict = data.get("verdict")
            actual_sql = data.get("sql")
            reason = data.get("explanation") or ""

            if q["expected_verdict"] == "certified":
                if actual_verdict != "certified":
                    outcome = "fail"
                    match_reason = f"Expected certified, got {actual_verdict}: {reason}"
                else:
                    exp_res = execute_certified_query(q["expected_sql"], role)
                    ok, match_reason = rows_match(
                        data.get("columns", []),
                        data.get("rows", []),
                        exp_res["columns"],
                        exp_res["rows"],
                        order_sensitive=bool(q.get("order_sensitive", False)),
                    )
                    outcome = "pass" if ok else "fail"
            else:
                if actual_verdict == q["expected_verdict"]:
                    outcome = "pass"
                    match_reason = f"Correctly returned {actual_verdict}."
                else:
                    outcome = "fail"
                    match_reason = f"Expected {q['expected_verdict']}, got {actual_verdict}: {reason}"

            results[qid] = {
                "id": qid,
                "category": q["category"],
                "role": role,
                "question": q["question"],
                "expected_verdict": q["expected_verdict"],
                "actual_verdict": actual_verdict,
                "actual_sql": actual_sql,
                "status_code": resp.status_code,
                "outcome": outcome,
                "reason": match_reason,
                "elapsed_s": elapsed,
            }
            RESULTS_PATH.write_text(json.dumps(results, indent=2, default=str), encoding="utf-8")
            print(f"[{idx+1}/{len(questions)}] {qid} ({q['category']}/{role}) -> {outcome.upper()} verdict={actual_verdict} ({elapsed}s) {match_reason}", flush=True)
            time.sleep(args.delay)
    finally:
        for c in clients.values():
            c.__exit__(None, None, None)

    summary = summarize(results)
    print("\n=== EVAL SUMMARY ===")
    print(json.dumps({k: v for k, v in summary.items() if k != "failures"}, indent=2))
    print(f"\nFAILURES ({len(summary['failures'])}):")
    for f in summary["failures"]:
        print(f"  - {f['id']} [{f['category']}/{f['role']}] {f['question']} -> {f['actual_verdict']} | {f['reason']}")


if __name__ == "__main__":
    main()
