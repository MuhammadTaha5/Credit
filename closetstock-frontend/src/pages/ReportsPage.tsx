import { useState } from "react";
import { BarChart3, FileText } from "lucide-react";
import { CreditEntriesReport } from "../components/reports/CreditEntriesReport";
import { CreditSummaryReport } from "../components/reports/CreditSummaryReport";
import "./ReportsPage.css";

type ReportTab = "summary" | "credits";

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>("summary");

  return (
    <div className="reports-page">
      <header className="reports-page-heading">
        <div>
          <span className="reports-page-eyebrow"><BarChart3 size={14} /> Business insights</span>
          <h1>Reports</h1>
          <p>Review credit activity and customer credit entries for any date range.</p>
        </div>
      </header>

      <nav className="reports-tabs" aria-label="Report type">
        <button
          type="button"
          className={activeTab === "summary" ? "active" : ""}
          aria-current={activeTab === "summary" ? "page" : undefined}
          onClick={() => setActiveTab("summary")}
        >
          <BarChart3 size={15} /> Summary
        </button>
        <button
          type="button"
          className={activeTab === "credits" ? "active" : ""}
          aria-current={activeTab === "credits" ? "page" : undefined}
          onClick={() => setActiveTab("credits")}
        >
          <FileText size={15} /> Credits Given
        </button>
        <button
          type="button"
          className="reports-tab-unavailable"
          disabled
          title="Payments Received report is not available yet."
        >
          Payments Received
        </button>
        <button
          type="button"
          className="reports-tab-unavailable"
          disabled
          title="Bad Debts / Ageing report is not available yet."
        >
          Bad Debts / Ageing
        </button>
      </nav>

      {activeTab === "summary" ? <CreditSummaryReport /> : <CreditEntriesReport />}
    </div>
  );
}
