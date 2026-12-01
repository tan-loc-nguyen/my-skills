# Helpers

Read only the section for the language you're instrumenting. Every helper is `_ilog(location, message, data, tag)` (Go: `ilog`), uses only the standard library, and never throws.

Before pasting:
- Replace `127.0.0.1:7777` with the address from `start` and the "Reaching the Server" table in SKILL.md.
- Put the helper **and every call** between marker lines, each marker alone on its own comment line.
- Add the helper once per file (Go: once per package).

Tested = sent a real entry to the log server.

## JavaScript / TypeScript — browser, Node 18+, Deno, Bun, React Native (tested: Chrome desktop and Android, iOS Safari, Node, Deno)

```js
// tan-instrument:start
const _ilog = (location, message, data, tag) => {
  try {
    let body;
    try { body = JSON.stringify({ location, message, data, tag }); }
    catch { body = JSON.stringify({ location, message, data: String(data), tag }); }
    void fetch('http://127.0.0.1:7777', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body }).catch(() => {});
  } catch {}
};
// tan-instrument:end
```

- TypeScript: annotate the parameters — `(location: string, message: string, data?: unknown, tag?: string)`.
- Put it at module scope, after the imports. `text/plain` keeps browser requests "simple", so no CORS preflight.
- Classic (non-module) scripts share one global scope: define the helper in one of them only.

Call:
```js
// tan-instrument:start
_ilog('CartButton.tsx:45', 'cart before add', { items, total }, 'A');
// tan-instrument:end
```

## Python (tested)

```python
# tan-instrument:start
def _ilog(location, message, data=None, tag=None):
    try:
        import json, urllib.request
        body = json.dumps({"location": location, "message": message, "data": data, "tag": tag}, default=str).encode()
        urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:7777", data=body), timeout=0.5).close()
    except Exception:
        pass
# tan-instrument:end
```

Imports stay inside the function, so nothing changes outside the markers. Inside a class, define it at module level, not as a method.

## Go (tested)

Go forbids unused or duplicate imports, so the helper goes in **its own new file** in the package. Register it first: `track --new <dir>/tan_instrument_ilog.go` — cleanup deletes it.

```go
// tan-instrument:start
package yourpackage // same package as the files you instrument

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"time"
)

var ilogClient = &http.Client{Timeout: 500 * time.Millisecond}

func ilog(location, message string, data any, tag string) {
	defer func() { _ = recover() }()
	body, err := json.Marshal(map[string]any{"location": location, "message": message, "data": data, "tag": tag})
	if err != nil {
		body, _ = json.Marshal(map[string]any{"location": location, "message": message, "data": fmt.Sprint(data), "tag": tag})
	}
	if resp, err := ilogClient.Post("http://127.0.0.1:7777", "application/json", bytes.NewReader(body)); err == nil {
		resp.Body.Close()
	}
}
// tan-instrument:end
```

Calls in other files of the package need no imports: `ilog("orders.go:42", "total", map[string]any{"total": total}, "A")`.

## Java 11+ (tested)

A private static method in the class you instrument. Fully qualified names, so no imports. `data` is sent as its `toString()`. On Android, `java.net.http` doesn't exist — use the Kotlin helper's approach.

```java
// tan-instrument:start
private static void _ilog(String location, String message, Object data, String tag) {
    try {
        java.util.function.Function<Object, String> q = o -> o == null ? "null" : "\"" + String.valueOf(o)
            .replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t") + "\"";
        String body = "{\"location\":" + q.apply(location) + ",\"message\":" + q.apply(message)
            + ",\"data\":" + q.apply(data) + ",\"tag\":" + q.apply(tag) + "}";
        java.net.http.HttpClient.newBuilder().connectTimeout(java.time.Duration.ofMillis(500)).build().send(
            java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://127.0.0.1:7777"))
                .timeout(java.time.Duration.ofMillis(500))
                .POST(java.net.http.HttpRequest.BodyPublishers.ofString(body)).build(),
            java.net.http.HttpResponse.BodyHandlers.discarding());
    } catch (Throwable ignored) {}
}
// tan-instrument:end
```

## Kotlin — JVM and Android (tested: JVM, Android API 37 app)

A private top-level function in the file you instrument. It sends on a background thread because Android forbids network calls on the main thread. Android apps block plain HTTP to anything but `127.0.0.1` by default — send to `127.0.0.1` through `adb reverse` (see Reaching the Server in SKILL.md).

```kotlin
// tan-instrument:start
private fun _ilog(location: String, message: String, data: Any? = null, tag: String? = null) {
    Thread {
        try {
            fun q(o: Any?) = if (o == null) "null" else "\"" + o.toString().replace("\\", "\\\\").replace("\"", "\\\"")
                .replace("\n", "\\n").replace("\r", "\\r").replace("\t", "\\t") + "\""
            val body = "{\"location\":${q(location)},\"message\":${q(message)},\"data\":${q(data)},\"tag\":${q(tag)}}"
            val c = java.net.URL("http://127.0.0.1:7777").openConnection() as java.net.HttpURLConnection
            c.requestMethod = "POST"; c.doOutput = true; c.connectTimeout = 500; c.readTimeout = 500
            c.outputStream.use { it.write(body.toByteArray()) }
            c.responseCode
            c.disconnect()
        } catch (_: Throwable) {}
    }.start()
}
// tan-instrument:end
```

## C# — .NET Core 3+ / .NET 5+ (tested: .NET 10)

Members of the class you instrument. Fully qualified names, so no `using`. Sends asynchronously; a console app that exits immediately may drop its last entries.

```csharp
// tan-instrument:start
private static readonly System.Net.Http.HttpClient _ilogClient = new System.Net.Http.HttpClient { Timeout = System.TimeSpan.FromMilliseconds(500) };
private static void _ilog(string location, string message, object data = null, string tag = null)
{
    try
    {
        string body;
        try { body = System.Text.Json.JsonSerializer.Serialize(new { location, message, data, tag }); }
        catch { body = System.Text.Json.JsonSerializer.Serialize(new { location, message, data = data?.ToString(), tag }); }
        _ = _ilogClient.PostAsync("http://127.0.0.1:7777", new System.Net.Http.StringContent(body))
            .ContinueWith(t => { _ = t.Exception; });
    }
    catch { }
}
// tan-instrument:end
```

## Ruby (tested)

A top-level method, callable from anywhere in the process.

```ruby
# tan-instrument:start
def _ilog(location, message, data = nil, tag = nil)
  require "json"
  require "net/http"
  body = begin
    JSON.generate({ location: location, message: message, data: data, tag: tag })
  rescue StandardError
    JSON.generate({ location: location, message: message, data: data.inspect, tag: tag })
  end
  Net::HTTP.start("127.0.0.1", 7777, open_timeout: 0.5, read_timeout: 0.5) { |http| http.post("/", body) }
rescue StandardError
  nil
end
# tan-instrument:end
```

## Rust (tested)

A plain function in the file you instrument; std only. `data` is a string — pass `&format!("{:?}", value)`.

```rust
// tan-instrument:start
#[allow(dead_code)]
fn _ilog(location: &str, message: &str, data: &str, tag: &str) {
    fn q(s: &str) -> String {
        let mut o = String::from("\"");
        for c in s.chars() {
            match c {
                '"' => o.push_str("\\\""),
                '\\' => o.push_str("\\\\"),
                '\n' => o.push_str("\\n"),
                '\r' => o.push_str("\\r"),
                '\t' => o.push_str("\\t"),
                c if (c as u32) < 0x20 => o.push_str(&format!("\\u{:04x}", c as u32)),
                c => o.push(c),
            }
        }
        o.push('"');
        o
    }
    let body = format!("{{\"location\":{},\"message\":{},\"data\":{},\"tag\":{}}}", q(location), q(message), q(data), q(tag));
    let _ = (|| -> std::io::Result<()> {
        use std::io::{Read, Write};
        use std::net::ToSocketAddrs;
        let t = std::time::Duration::from_millis(500);
        let addr = "127.0.0.1:7777".to_socket_addrs()?.next().ok_or_else(|| std::io::Error::from(std::io::ErrorKind::NotFound))?;
        let mut s = std::net::TcpStream::connect_timeout(&addr, t)?;
        s.set_write_timeout(Some(t))?;
        s.set_read_timeout(Some(t))?;
        write!(s, "POST / HTTP/1.1\r\nHost: localhost\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}", body.len(), body)?;
        let _ = s.read(&mut [0u8; 64]);
        Ok(())
    })();
}
// tan-instrument:end
```

## Swift — iOS, macOS (tested: macOS, iOS simulator app)

File-private, so two instrumented files don't clash. Needs `Foundation` (UIKit and SwiftUI files already have it). App Transport Security allows this plain HTTP to `127.0.0.1`, `localhost`, and LAN IPs without any `Info.plist` exception.

```swift
// tan-instrument:start
fileprivate func _ilog(_ location: String, _ message: String, _ data: Any? = nil, _ tag: String? = nil) {
    var payload: [String: Any] = ["location": location, "message": message]
    if let tag = tag { payload["tag"] = tag }
    if let data = data { payload["data"] = JSONSerialization.isValidJSONObject(["d": data]) ? data : String(describing: data) }
    guard let url = URL(string: "http://127.0.0.1:7777"),
          let body = try? JSONSerialization.data(withJSONObject: payload) else { return }
    var request = URLRequest(url: url, timeoutInterval: 0.5)
    request.httpMethod = "POST"
    request.httpBody = body
    URLSession.shared.dataTask(with: request).resume()
}
// tan-instrument:end
```

## Shell — bash, zsh, sh (tested)

Values containing double quotes make invalid JSON; the server still records them, as `raw`.

```sh
# tan-instrument:start
_ilog() { curl -s -m 0.5 -o /dev/null -X POST "http://127.0.0.1:7777" --data-binary "{\"location\":\"$1\",\"message\":\"$2\",\"data\":\"$3\",\"tag\":\"$4\"}" 2>/dev/null || true; }
# tan-instrument:end
```

## Any other language

Write a helper to this contract:
- POST a JSON object with `location`, `message`, `data`, `tag` to the server.
- Send synchronously with a ~500 ms timeout — a local POST takes about a millisecond, and short-lived processes don't drop entries. Only fire-and-forget where the platform has no synchronous option or forbids blocking (browser JS, Swift, Android's main thread).
- Never throw: catch every error, including serialization (fall back to a string).
- Standard library only; no new imports outside the markers. If the language forces top-level imports, put the helper in its own new file (`track --new`).
