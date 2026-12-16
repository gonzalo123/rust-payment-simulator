// A read-only probe for the local demo. Each client owns one HTTP stream.
const url = (process.env.BASE_URL || "http://127.0.0.1:8080") + "/api/events";
const clients = Number(process.argv[2] || 20);
if (!Number.isInteger(clients) || clients < 1 || clients > 100)
  throw new Error("Choose 1 to 100 clients");

async function observe() {
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const ticks = new Map();
  let buffer = "";
  for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const events = buffer.split("\n\n");
    buffer = events.pop();
    for (const event of events) {
      if (!event.startsWith("data:")) continue;
      const snapshot = JSON.parse(event.slice(5));
      if (!snapshot?.rate) throw new Error("Resume the simulation first");
      const {tick,total} = snapshot.series.at(-1);
      ticks.set(tick, total);
      if (ticks.size === 11) return ticks;
    }
  }
  throw new Error("Stream closed early");
}
const streams = await Promise.all(Array.from({length:clients}, observe));
const common = Array.from(streams[0]).filter(([tick,total]) =>
  streams.every(stream => stream.get(tick) === total));
const gaps = streams.filter(stream => Math.max(...stream.keys()) - Math.min(...stream.keys()) > 10);
console.log({clients, samplesPerClient:11, matchingSeconds:common.length,
  clientsWithGaps:gaps.length, paymentsInMatchingSeconds:common.reduce((s,[,n])=>s+n,0)});
if (gaps.length || common.length < 10) process.exitCode = 1;
