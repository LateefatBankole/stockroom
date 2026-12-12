import { useEffect, useState } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:4000";

export default function App() {
  const [health, setHealth] = useState("checking...");

  useEffect(() => {
    fetch(`${API_URL}/api/v1/health`)
      .then(async (r) => {
        const text = await r.text();
        setHealth(r.ok ? text : `API error ${r.status}: ${text}`);
      })
      .catch(() => setHealth("API unreachable"));
  }, []);

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>StockRoom</h1>
      <p>API: {health}</p>
    </main>
  );
}
