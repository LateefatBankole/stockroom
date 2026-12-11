import { useEffect, useState } from "react";

export default function App() {
  const [health, setHealth] = useState("checking...");

  useEffect(() => {
    fetch("http://localhost:4000/api/v1/health")
      .then((r) => r.json())
      .then((d) => setHealth(JSON.stringify(d)))
      .catch(() => setHealth("API unreachable"));
  }, []);

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif" }}>
      <h1>StockRoom</h1>
      <p>API: {health}</p>
    </main>
  );
}
