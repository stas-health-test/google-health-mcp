// Lets the server's plain address work as a connector URL, for people who leave out /mcp.
//
// Clients only accept sign-in details for the exact address they were given, so "/" gets its
// own. Behind them is the same /mcp resource: sign-ins for either address are interchangeable.

const METADATA = "/.well-known/oauth-protected-resource";

/** Passes the request to handle(request), translating between the plain address and /mcp. */
export async function serveRootAddress(request, handle) {
  const url = new URL(request.url);
  const { origin, pathname } = url;
  const namesRoot = (resource) => resource === origin || resource === `${origin}/`;
  const isRead = request.method === "GET" || request.method === "HEAD";

  // A browser opening "/" still gets the home page.
  if (pathname === "/" && !(isRead && !request.headers.get("Accept")?.includes("text/event-stream"))) {
    url.pathname = "/mcp";
    const res = await handle(new Request(url, request));
    const challenge = res.headers.get("WWW-Authenticate");
    if (!challenge) return res;
    const own = new Response(res.body, res);
    own.headers.set("WWW-Authenticate", challenge.replace(`${METADATA}/mcp`, METADATA));
    return own;
  }
  if (pathname === METADATA && request.method === "GET") {
    url.pathname = `${METADATA}/mcp`;
    const res = await handle(new Request(url, request));
    const own = new Response(JSON.stringify({ ...(await res.json()), resource: origin }), res);
    own.headers.delete("Content-Length");
    return own;
  }
  if (pathname === "/authorize" && namesRoot(url.searchParams.get("resource"))) {
    url.searchParams.set("resource", `${origin}/mcp`);
    return handle(new Request(url, request));
  }
  if (pathname === "/token" && request.method === "POST") {
    const form = new URLSearchParams(await request.clone().text());
    if (namesRoot(form.get("resource"))) {
      form.set("resource", `${origin}/mcp`);
      const headers = new Headers(request.headers);
      headers.delete("Content-Length");
      return handle(new Request(url, { method: "POST", headers, body: form.toString() }));
    }
  }
  return handle(request);
}
