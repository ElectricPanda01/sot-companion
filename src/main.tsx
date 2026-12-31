import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { ConfirmProvider } from "./state/ConfirmProvider";
import { TrackerStateProvider } from "./state/TrackerStateProvider";
import "@fontsource/open-sans/400.css";
import "@fontsource/open-sans/500.css";
import "@fontsource/open-sans/600.css";
import "@fontsource/open-sans/700.css";
import "@fontsource/open-sans/800.css";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TrackerStateProvider>
      <ConfirmProvider>
        <App />
      </ConfirmProvider>
    </TrackerStateProvider>
  </StrictMode>,
);
