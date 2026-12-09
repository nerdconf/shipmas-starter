import { handleRequest } from "../src/handler.mjs";

const MAX_ADAPTER_BODY_BYTES = 256 * 1024;

function buildNormalizedUrl(requestUrl) {
  const parsed = new URL(requestUrl, "http://localhost");
  const forwardedPath = parsed.searchParams.get("__path");
  if ((parsed.pathname === "/api/index" || parsed.pathname === "/api/index.mjs") && forwardedPath !== null) {
    const cleanPath = forwardedPath.startsWith("/") ? forwardedPath : `/${forwardedPath}`;
    const rest = new URLSearchParams(parsed.searchParams);
    rest.delete("__path");
    const qs = rest.toString();
    return qs ? `${cleanPath}?${qs}` : cleanPath;
  }
  return `${parsed.pathname}${parsed.search}`;
}

export async function handleFetchRequest(request, env = process.env) {
  const method = (request.method || "GET").toUpperCase();
  const headers = {};
  request.headers.forEach((value, key) => {
    headers[key.toLowerCase()] = value;
  });

  let rawBody = "";
  if (method !== "GET" && method !== "HEAD") {
    const buf = Buffer.from(await request.arrayBuffer());
    if (buf.length > MAX_ADAPTER_BODY_BYTES) {
      return new Response(JSON.stringify({ error: "payload_too_large" }), {
        status: 413,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
        },
      });
    }
    rawBody = buf;
  }

  const req = {
    method,
    url: buildNormalizedUrl(request.url),
    headers,
    rawBody,
  };

  let statusCode = 200;
  const responseHeaders = new Headers();
  let responseBody = "";

  const res = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code) {
      statusCode = code;
    },
    setHeader(name, value) {
      responseHeaders.set(name, String(value));
    },
    end(chunk = "") {
      responseBody = chunk;
    },
  };

  await handleRequest(req, res, env);
  return new Response(responseBody, { status: statusCode, headers: responseHeaders });
}

export default {
  async fetch(request) {
    return handleFetchRequest(request, process.env);
  },
};
