#!/usr/bin/env python3
import asyncio
import os
import http.server
import json
import subprocess
import threading
import time
import urllib.request
import websockets

PORT = 3355
CDP_PORT = 9222
CHROME = os.environ.get("CHROME_BIN", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")

def start_http_server():
    Handler = http.server.SimpleHTTPRequestHandler
    with http.server.ThreadingHTTPServer(('127.0.0.1', PORT), Handler) as httpd:
        httpd.serve_forever()

async def test_page_cdp(ws_url, page_url):
    print(f"\n--- Testing {page_url} via Chrome CDP ---")
    async with websockets.connect(ws_url) as ws:
        # Enable Page, Runtime, Console
        await ws.send(json.dumps({"id": 1, "method": "Page.enable"}))
        await ws.send(json.dumps({"id": 2, "method": "Runtime.enable"}))
        await ws.send(json.dumps({"id": 3, "method": "Console.enable"}))
        
        # Navigate
        await ws.send(json.dumps({"id": 4, "method": "Page.navigate", "params": {"url": page_url}}))
        
        loaded = False
        errors = []
        warnings = []
        start_time = time.time()
        
        while time.time() - start_time < 15:
            try:
                msg = await asyncio.wait_for(ws.recv(), timeout=0.8)
                data = json.loads(msg)
                method = data.get("method", "")
                
                if method == "Page.loadEventFired":
                    loaded = True
                if method == "Runtime.exceptionThrown":
                    err = data["params"]["exceptionDetails"]
                    text = err.get("text", "") + " " + err.get("exception", {}).get("description", "")
                    errors.append(f"JS Exception: {text}")
                elif method == "Console.messageAdded":
                    level = data["params"]["message"]["level"]
                    text = data["params"]["message"]["text"]
                    if level == "error":
                        errors.append(f"Console Error: {text}")
                    elif level == "warning":
                        warnings.append(f"Console Warning: {text}")
            except asyncio.TimeoutError:
                if loaded:
                    break
                
        if loaded:
            checks = """
            (() => {
              const find = s => document.querySelector(s);
              if (document.readyState !== 'complete' || location.href !== EXPECTED_URL)
                return 'Incomplete page navigation';
              const p = location.pathname;
              if (p === '/' || p === '/day.html') {
                const assumed = find('#cSaving');
                const result = find('#rCost');
                if (result.textContent !== '$2,295') return 'Missing or incorrect estimate';
                assumed.value = 0;
                assumed.dispatchEvent(new Event('input'));
                if (result.textContent !== '$0') return 'Calculator ignores savings input';
                assumed.value = 50;
                find('#cPrice').value = 6;
                find('#cPrice').dispatchEvent(new Event('input'));
                if (result.textContent !== '$4,590') return 'Calculator ignores token price';
              }
              if (p === '/invest.html' && find('#enquiryForm').hidden) return 'Enquiry form unavailable';
              if (p === '/contact.html') {
                const input = find('#cBody');
                input.value = 'a'.repeat(4001);
                input.dispatchEvent(new Event('input'));
                if (find('#cCount').textContent !== '4001 / 4000') return 'Incorrect contact counter';
                find('#contactForm').dispatchEvent(new Event('submit', {cancelable:true}));
                if (input.value.length !== 4001 || input.getAttribute('aria-invalid') !== 'true')
                  return 'Long messages must be retained and rejected';
              }
              if (find('#mobilePanel') && !find('#mobilePanel a:first-child[href$="#waitlist"]'))
                return 'Waitlist link not first';
              return document.querySelector('main') || document.querySelector('h1') ? 'ok' : 'Missing content';
            })()
            """
            await ws.send(json.dumps({"id": 5, "method": "Runtime.evaluate",
                                      "params": {"expression": checks.replace('EXPECTED_URL', json.dumps(page_url)), "returnByValue": True}}))
            while True:
                reply = json.loads(await asyncio.wait_for(ws.recv(), timeout=5))
                if reply.get("id") == 5:
                    result = reply["result"]["result"]
                    if result.get("value") != "ok":
                        errors.append(str(result))
                    break
        if not loaded:
            errors.append("Page did not load")
        if errors:
            print(f"❌ Errors found on {page_url}:")
            for e in errors:
                print("   ", e)
        else:
            print(f"✓ No runtime/console errors on {page_url}")
            
        return len(errors) == 0

async def main():
    t = threading.Thread(target=start_http_server, daemon=True)
    t.start()
    time.sleep(0.5)
    
    # Launch Headless Chrome
    chrome_proc = subprocess.Popen([
        CHROME,
        "--headless=new",
        "--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage",
        "about:blank",
        f"--remote-debugging-port={CDP_PORT}",
        "--user-data-dir=/tmp/chrome-test-profile"
    ], stdout=subprocess.DEVNULL, stderr=None)
    
    # Wait for Chrome CDP port to become ready
    tabs = None
    for _ in range(10):
        time.sleep(0.5)
        try:
            tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{CDP_PORT}/json").read())
            if tabs and any(t["type"] == "page" for t in tabs):
                break
        except Exception:
            pass
    assert tabs and len(tabs) > 0, "FATAL: Chrome CDP did not start in time"
    
    try:
        ws_url = next(t["webSocketDebuggerUrl"] for t in tabs if t["type"] == "page")
        
        pages = [
            f"http://127.0.0.1:{PORT}/",
            f"http://127.0.0.1:{PORT}/invest.html",
            f"http://127.0.0.1:{PORT}/invest/deck.html",
            f"http://127.0.0.1:{PORT}/invest/terms.html",
            f"http://127.0.0.1:{PORT}/invest/wire.html",
            f"http://127.0.0.1:{PORT}/invest/policy.html",
            f"http://127.0.0.1:{PORT}/invest/disclosures.html",
            f"http://127.0.0.1:{PORT}/contact.html",
            f"http://127.0.0.1:{PORT}/about.html",
            f"http://127.0.0.1:{PORT}/architecture.html",
            f"http://127.0.0.1:{PORT}/compare.html",
            f"http://127.0.0.1:{PORT}/benchmarks.html",
            f"http://127.0.0.1:{PORT}/research.html",
            f"http://127.0.0.1:{PORT}/research/why-cosine-similarity-fails-multi-hop-reasoning.html",
            f"http://127.0.0.1:{PORT}/research/hypergraph-vs-vector-rag-token-math.html",
            f"http://127.0.0.1:{PORT}/research/dpdp-compliant-agent-memory-india.html",
            f"http://127.0.0.1:{PORT}/docs.html",
            f"http://127.0.0.1:{PORT}/resume.html",
            f"http://127.0.0.1:{PORT}/hi.html",
            f"http://127.0.0.1:{PORT}/day.html",
            f"http://127.0.0.1:{PORT}/admin.html",
            f"http://127.0.0.1:{PORT}/privacy-policy.html",
            f"http://127.0.0.1:{PORT}/terms-of-service.html",
            f"http://127.0.0.1:{PORT}/404.html"
        ]
        
        all_passed = True
        for p in pages:
            passed = await test_page_cdp(ws_url, p)
            if not passed:
                all_passed = False
                
        print("\n==================================================")
        if all_passed:
            print("ALL PAGES PASSED HEADLESS CHROME BROWSER TESTING!")
        else:
            raise SystemExit("SOME PAGES HAD ERRORS")
        print("==================================================")
    finally:
        chrome_proc.terminate()

if __name__ == "__main__":
    asyncio.run(main())
