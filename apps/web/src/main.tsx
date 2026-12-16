import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@design/tokens.css";
import "./styles/tailwind.css";
import "./styles/app.css";
import "./styles/refinement.css";
import "./styles/responsive.css";
import { App } from "./App";
import { I18nProvider } from "./i18n";
import { AuthProvider } from "./auth";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
);
