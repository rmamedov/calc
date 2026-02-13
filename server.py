#!/usr/bin/env python3
import datetime as dt
import html
import json
import os
import re
import urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

MINFIN_URL = "https://minfin.com.ua/ua/currency/"
TARGET_NAME = "Середній курс валюти в банках"
TARGET_DESCRIPTION = "Курс продажу"


def fetch_currency_rates():
  req = urllib.request.Request(
    MINFIN_URL,
    headers={
      "User-Agent": (
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
      )
    },
  )

  with urllib.request.urlopen(req, timeout=20) as response:
    page = response.read().decode("utf-8", errors="ignore")

  scripts = re.findall(
    r"<script[^>]+type=\"application/ld\+json\"[^>]*>(.*?)</script>",
    page,
    flags=re.IGNORECASE | re.DOTALL,
  )

  rates = {}
  for raw_script in scripts:
    payload = html.unescape(raw_script.strip())
    try:
      data = json.loads(payload)
    except json.JSONDecodeError:
      continue

    if not isinstance(data, dict):
      continue

    items = data.get("mainEntity", {}).get("itemListElement")
    if not isinstance(items, list):
      continue

    for item in items:
      if not isinstance(item, dict):
        continue

      currency = str(item.get("currency", "")).upper()
      name = str(item.get("name", ""))
      description = str(item.get("description", ""))
      price = item.get("currentExchangeRate", {}).get("price")

      if not currency or TARGET_NAME not in name or TARGET_DESCRIPTION not in description:
        continue

      try:
        rates[currency] = float(str(price).replace(",", "."))
      except (TypeError, ValueError):
        continue

    if rates:
      break

  if not rates:
    raise RuntimeError("Не вдалося отримати курси валют з Minfin")

  rates["UAH"] = 1.0

  source_date = None
  date_match = re.search(r"Курс валют на (\d{2}\.\d{2}\.\d{4})", page)
  if date_match:
    source_date = date_match.group(1)

  return {
    "base": "UAH",
    "rates": rates,
    "rate_type": f"{TARGET_NAME}, {TARGET_DESCRIPTION}",
    "source": MINFIN_URL,
    "source_date": source_date,
    "fetched_at": dt.datetime.now(dt.timezone.utc).isoformat(),
  }


class AppHandler(SimpleHTTPRequestHandler):
  def do_GET(self):
    parsed = urlparse(self.path)
    if parsed.path == "/api/currency-rates":
      self.handle_currency_rates()
      return
    super().do_GET()

  def handle_currency_rates(self):
    try:
      payload = fetch_currency_rates()
      self.send_json(payload, status=200)
    except Exception as exc:
      self.send_json(
        {
          "error": "Не вдалося завантажити курси валют",
          "details": str(exc),
          "source": MINFIN_URL,
        },
        status=502,
      )

  def send_json(self, data, status=200):
    body = json.dumps(data, ensure_ascii=False).encode("utf-8")
    self.send_response(status)
    self.send_header("Content-Type", "application/json; charset=utf-8")
    self.send_header("Cache-Control", "no-store")
    self.send_header("Content-Length", str(len(body)))
    self.end_headers()
    self.wfile.write(body)


def run():
  port = int(os.environ.get("PORT", "8080"))
  server = ThreadingHTTPServer(("0.0.0.0", port), AppHandler)
  print(f"Server started: http://127.0.0.1:{port}")
  try:
    server.serve_forever()
  except KeyboardInterrupt:
    pass
  finally:
    server.server_close()


if __name__ == "__main__":
  run()
