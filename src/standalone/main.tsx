/**
 * Entry point for the single-file standalone build (`npm run build:standalone`).
 * Installs the in-browser API before the app renders, then mounts the regular app.
 */
import { installMockApi } from "./mockApi";
installMockApi();

import { createRoot } from "react-dom/client";
import App from "../App";
import "../index.css";
import { StandaloneSettings } from "./StandaloneSettings";

try {
  if (!localStorage.getItem("user_id")) localStorage.setItem("user_id", "demo-user-id");
} catch {
  /* storage unavailable */
}

createRoot(document.getElementById("root")!).render(
  <>
    <App />
    <StandaloneSettings />
  </>
);
