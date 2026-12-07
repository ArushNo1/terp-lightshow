import { createRoot } from "react-dom/client";
import { loadGame } from "../../../lib/runtime/game.js";
import App from "./App.jsx";
import { Button, Notice } from "./components.jsx";
import "./styles.css";

const root = createRoot(document.getElementById("root"));

async function renderGame() {
  root.render(
    <main className="participant-page">
      <p role="status">Loading game…</p>
    </main>,
  );
  try {
    const game = await loadGame();
    root.render(<App game={game} />);
  } catch {
    root.render(
      <main className="participant-page">
        <Notice error>The shared game could not be loaded.</Notice>
        <Button onClick={renderGame}>Try again</Button>
      </main>,
    );
  }
}

renderGame();
