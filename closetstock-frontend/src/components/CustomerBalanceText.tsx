import type { BalanceType } from "../types/customers";
import { formatRs } from "../utils/amountInWords";
import "./CustomerBalanceText.css";

interface CustomerBalanceTextProps {
  balance: string;
  balanceType: BalanceType;
}

export function CustomerBalanceText({
  balance,
  balanceType,
}: CustomerBalanceTextProps) {
  const formatted = formatRs(balance);

  return (
    <span className={`customer-balance customer-balance--${balanceType}`}>
      {formatted}
      {balanceType === "advance" && " (Advance)"}
      {balanceType === "settled" && " (Settled)"}
    </span>
  );
}
