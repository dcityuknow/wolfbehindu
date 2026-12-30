// Proxy to Pimlico: the API key stays on the server (Vercel env var PIMLICO_API_KEY), never in the web bundle.
const ALLOWED = /^(eth_(sendUserOperation|estimateUserOperationGas|getUserOperationReceipt|getUserOperationByHash|supportedEntryPoints|chainId)|pimlico_getUserOperationGasPrice|pimlico_getUserOperationStatus|pm_(getPaymasterData|getPaymasterStubData|sponsorUserOperation))$/;

export default async function handler(req, res) {
  const reply = (status, text) => { res.statusCode = status; res.setHeader("content-type", "application/json"); res.end(text); };
  if (req.method !== "POST") return reply(405, '{"error":"POST only"}');
  const key = process.env.PIMLICO_API_KEY;
  if (!key) return reply(500, '{"error":"PIMLICO_API_KEY is not set on the server"}');
  try {
    let body = req.body;
    if (body === undefined) { let s = ""; for await (const c of req) { s += c; if (s.length > 200_000) return reply(413, '{"error":"too large"}'); } body = JSON.parse(s); }
    else if (typeof body === "string") body = JSON.parse(body);
    if (!ALLOWED.test(body?.method)) return reply(403, '{"error":"method not allowed"}');   // single calls only, listed methods only
    const r = await fetch(`https://api.pimlico.io/v2/sepolia/rpc?apikey=${key}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    reply(r.status, await r.text());
  } catch { reply(502, '{"error":"proxy failed"}'); }
}
