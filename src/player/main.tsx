import { createRoot } from "react-dom/client";
import { PlayerApp } from "./PlayerApp";
import "./player.css";

const root = document.getElementById("player-root");
if (root) createRoot(root).render(<PlayerApp />);
