import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  LayoutDashboard,
  ArrowLeftRight,
  Pause,
  Play,
  Zap,
  ChevronDown,
} from "lucide-react";
import { Overview } from "./Overview";
import { Transactions } from "./Transactions";
import { type Feed, fmt } from "./model";
import "@fontsource-variable/inter";
import "./style.css";
function App() {
  const [feed, set] = useState<Feed>(),
    [online, connect] = useState(false),
    [rate, select] = useState(100),
    [all, show] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => {
    const source = new EventSource("/api/events");
    source.onmessage = (e) => {
      const data: Feed | null = JSON.parse(e.data);
      connect(!!data);
      if (data) {
        set(data);
        if (data.rate) select(data.rate);
      }
    };
    source.onerror = () => connect(false);
    return () => source.close();
  }, []);
  async function update(rate: number) {
    try {
      const response = await fetch("/api/traffic", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rate }),
      });
      fail(!response.ok);
    } catch {
      fail(true);
    }
  }
  const paused = feed?.rate === 0;
  return (
    <>
      <header>
        <nav>
          <div className="brand">
            <Activity size={29} strokeWidth={3} />
            Pulse
          </div>
          {[LayoutDashboard, ArrowLeftRight].map((Icon, i) => (
            <button
              key={i}
              className={all === !!i ? "selected" : ""}
              onClick={() => show(!!i)}
            >
              <Icon size={17} />
              {i ? "Transactions" : "Overview"}
            </button>
          ))}
          <div className="connection">
            <i style={{ background: online ? "#45e2b4" : "orange" }} />
            {online ? "Connected" : "Connecting"}
          </div>
        </nav>
      </header>
      <main>
        <div className="flex flex-wrap justify-between gap-4 items-center mb-2">
          <div>
            <h1>{all ? "Transactions" : "Payment monitor"}</h1>
            <p className="text-slate-500 mt-1">
              Shared simulation ·{" "}
              {paused ? "Simulation paused" : "Live updates every second"}
            </p>
          </div>
          <div className="flex gap-3">
            <label className="control">
              <Zap size={16} />
              <select
                aria-label="Traffic limit"
                value={rate}
                onChange={(e) => {
                  select(+e.target.value);
                  if (!paused) update(+e.target.value);
                }}
              >
                {[10, 100, 1000].map((n) => (
                  <option key={n} value={n}>
                    Up to {fmt(n)}/s
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </label>
            <button
              disabled={!online}
              className="control primary"
              onClick={() => update(paused ? rate : 0)}
            >
              {paused ? (
                <>
                  <Play size={16} />
                  Resume
                </>
              ) : (
                <>
                  <Pause size={16} />
                  Pause
                </>
              )}
            </button>
          </div>
        </div>
        {error && <p role="alert">Could not update traffic. Try again.</p>}
        {!online && <p role="status">Waiting for the payment stream…</p>}
        {feed && (
          <>
            {!all && <Overview series={feed.series} />}
            <Transactions
              payments={feed.payments}
              all={all}
              expand={() => show(true)}
            />
          </>
        )}
        <footer>Pulse · Rust / Axum + PostgreSQL</footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
