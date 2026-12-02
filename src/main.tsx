import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import "./styles.css";
import { CONFIG } from "./config";
import { FilterProvider } from "./lib/filters";
import { AuthGate } from "./components/AuthGate";
import { Layout } from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Growth from "./pages/Growth";
import BatchPlanner from "./pages/BatchPlanner";
import ProfitLoss from "./pages/ProfitLoss";
import Import from "./pages/Import";
import Email from "./pages/Email";
import Costs from "./pages/Costs";

document.documentElement.style.setProperty("--brand", CONFIG.brandColor);
document.title = `${CONFIG.pharmacyName} · Insights`;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthGate>
      <FilterProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="growth" element={<Growth />} />
              <Route path="batch-planner" element={<BatchPlanner />} />
              <Route path="pl" element={<ProfitLoss />} />
              <Route path="costs" element={<Costs />} />
              <Route path="import" element={<Import />} />
              <Route path="email" element={<Email />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </FilterProvider>
    </AuthGate>
  </StrictMode>,
);
