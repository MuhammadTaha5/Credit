import { useState } from "react";
import { Banknote, BarChart3, Clock3, FileText } from "lucide-react";
import { BadDebtsReport } from "../components/reports/BadDebtsReport";
import { CreditEntriesReport } from "../components/reports/CreditEntriesReport";
import { CreditSummaryReport } from "../components/reports/CreditSummaryReport";
import { PaymentReport } from "../components/reports/PaymentReport";
import "./ReportsPage.css";

type ReportTab = "summary" | "credits" | "payments" | "bad-debts";

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>("summary");

  return (
    <div className="reports-page">
      <header className="reports-page-heading">
        <div>
          <span className="reports-page-eyebrow"><BarChart3 size={14} /> Business insights</span>
          <h1>Reports</h1>
          <p>Review credit activity, payments received, and customer entries for any date range.</p>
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
          className={activeTab === "payments" ? "active" : ""}
          aria-current={activeTab === "payments" ? "page" : undefined}
          onClick={() => setActiveTab("payments")}
        >
          <Banknote size={15} /> Payments Received
        </button>
        <button
          type="button"
          className={activeTab === "bad-debts" ? "active" : ""}
          aria-current={activeTab === "bad-debts" ? "page" : undefined}
          onClick={() => setActiveTab("bad-debts")}
        >
          <Clock3 size={15} /> Bad Debts / Ageing
        </button>
      </nav>

      {activeTab === "summary" ? (
        <CreditSummaryReport />
      ) : activeTab === "credits" ? (
        <CreditEntriesReport />
      ) : activeTab === "payments" ? (
        <PaymentReport />
      ) : (
        <BadDebtsReport />
      )}
    </div>
  );
}
