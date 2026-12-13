import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { getApiErrorMessage } from "../api/client";
import { createCustomerRequest } from "../api/customers";
import type { ApiResponse } from "../types/auth";
import { amountToEnglishWords } from "../utils/amountInWords";
import "./AddCustomerPage.css";

const DECIMAL_REGEX = /^-?\d{1,10}(\.\d{1,2})?$/;
const NON_NEGATIVE_DECIMAL_REGEX = /^\d{1,10}(\.\d{1,2})?$/;

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeDecimalString(raw: string): string {
  return raw.replace(/,/g, "").trim();
}

interface FieldErrors {
  name?: string;
  phone?: string;
  address?: string;
  openingBalance?: string;
  openingDate?: string;
  creditLimit?: string;
  defaultDueDays?: string;
}

export function AddCustomerPage() {
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0");
  const [openingDate, setOpeningDate] = useState(getTodayDateString);
  const [creditLimit, setCreditLimit] = useState("");
  const [defaultDueDays, setDefaultDueDays] = useState("30");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const openingWords = amountToEnglishWords(openingBalance);
  const creditLimitWords = creditLimit.trim()
    ? amountToEnglishWords(creditLimit)
    : "";

  const handlePhoneChange = (raw: string) => {
    // Strip spaces, dashes, and non-digit characters automatically.
    const digitsOnly = raw.replace(/\D/g, "").slice(0, 20);
    setPhone(digitsOnly);
    if (fieldErrors.phone) {
      setFieldErrors((prev) => ({ ...prev, phone: undefined }));
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");

    const errors: FieldErrors = {};
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    const cleanOpening = normalizeDecimalString(openingBalance) || "0.00";
    const cleanCreditLimit = normalizeDecimalString(creditLimit);
    const trimmedDueDays = defaultDueDays.trim();

    if (trimmedName.length < 2 || trimmedName.length > 150) {
      errors.name = "Customer name must be between 2 and 150 characters.";
    }

    if (!phone) {
      errors.phone = "Phone number is required.";
    } else if (phone.length < 7 || phone.length > 20) {
      errors.phone = "Phone number must be between 7 and 20 digits.";
    }

    if (trimmedAddress.length > 255) {
      errors.address = "Address cannot exceed 255 characters.";
    }

    if (!DECIMAL_REGEX.test(cleanOpening)) {
      errors.openingBalance =
        "Enter a valid decimal amount (up to 2 decimal places).";
    }

    if (cleanCreditLimit && !NON_NEGATIVE_DECIMAL_REGEX.test(cleanCreditLimit)) {
      errors.creditLimit =
        "Credit limit must be zero or a positive decimal amount.";
    }

    let parsedDueDays: number | null = null;
    if (trimmedDueDays !== "") {
      const numericDueDays = Number(trimmedDueDays);
      if (!Number.isInteger(numericDueDays) || numericDueDays < 0) {
        errors.defaultDueDays = "Default due days must be 0 or greater.";
      } else {
        parsedDueDays = numericDueDays;
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError("Please fix the highlighted fields before saving.");
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await createCustomerRequest({
        name: trimmedName,
        phone,
        address: trimmedAddress || null,
        openingBalance: cleanOpening,
        openingDate: openingDate || null,
        creditLimit: cleanCreditLimit || null,
        defaultDueDays: parsedDueDays,
      });

      navigate("/customers", {
        replace: true,
        state: {
          successMessage: `${result.message} (${result.customer.name})`,
        },
      });
    } catch (err) {
      if (axios.isAxiosError<ApiResponse<unknown>>(err)) {
        if (err.response?.status === 409) {
          const message =
            err.response.data?.message ||
            "A customer with this phone number already exists.";
          setFieldErrors({ phone: message });
          setFormError(message);
          return;
        }
      }

      setFormError(
        getApiErrorMessage(err, "Unable to save customer. Please try again.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="add-customer-page">
      <header className="add-customer-header-card">
        <h1>Add Customer</h1>
      </header>

      <section className="add-customer-card">
        <form onSubmit={handleSubmit} className="add-customer-form" noValidate>
          <div className="add-customer-grid-asym">
            <div className="customer-field">
              <label htmlFor="customer-name">
                Customer Name <span className="required-star">*</span>
              </label>
              <div
                className={`customer-input-wrap ${
                  fieldErrors.name ? "customer-input-wrap--invalid" : ""
                }`}
              >
                <input
                  id="customer-name"
                  type="text"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                    if (fieldErrors.name) {
                      setFieldErrors((prev) => ({ ...prev, name: undefined }));
                    }
                  }}
                  placeholder="e.g. Ali Khan"
                  disabled={submitting}
                />
              </div>
              {fieldErrors.name && (
                <span className="customer-field-error">{fieldErrors.name}</span>
              )}
            </div>

            <div className="customer-field">
              <label htmlFor="customer-phone">
                Phone <span className="required-star">*</span> (unique)
              </label>
              <div
                className={`customer-input-wrap ${
                  fieldErrors.phone ? "customer-input-wrap--invalid" : ""
                }`}
              >
                <input
                  id="customer-phone"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(event) => handlePhoneChange(event.target.value)}
                  placeholder="e.g. 03001234567"
                  disabled={submitting}
                />
              </div>
              {fieldErrors.phone ? (
                <span className="customer-field-error">
                  {fieldErrors.phone}
                </span>
              ) : (
                <span className="customer-field-hint">
                  Digits only — spaces and dashes are stripped automatically.
                </span>
              )}
            </div>
          </div>

          <div className="customer-field">
            <label htmlFor="customer-address">Address</label>
            <div
              className={`customer-input-wrap ${
                fieldErrors.address ? "customer-input-wrap--invalid" : ""
              }`}
            >
              <input
                id="customer-address"
                type="text"
                value={address}
                onChange={(event) => {
                  setAddress(event.target.value);
                  if (fieldErrors.address) {
                    setFieldErrors((prev) => ({ ...prev, address: undefined }));
                  }
                }}
                placeholder="e.g. Anarkali Bazaar, Lahore"
                disabled={submitting}
              />
            </div>
            {fieldErrors.address && (
              <span className="customer-field-error">
                {fieldErrors.address}
              </span>
            )}
          </div>

          <div className="add-customer-grid-2">
            <div className="customer-field">
              <label htmlFor="customer-opening-balance">Opening Balance</label>
              <div
                className={`customer-input-wrap ${
                  fieldErrors.openingBalance
                    ? "customer-input-wrap--invalid"
                    : ""
                }`}
              >
                <input
                  id="customer-opening-balance"
                  type="text"
                  inputMode="decimal"
                  value={openingBalance}
                  onChange={(event) => {
                    setOpeningBalance(event.target.value);
                    if (fieldErrors.openingBalance) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        openingBalance: undefined,
                      }));
                    }
                  }}
                  placeholder="0.00"
                  disabled={submitting}
                />
              </div>
              {openingWords && (
                <span className="customer-field-words">{openingWords}</span>
              )}
              {fieldErrors.openingBalance ? (
                <span className="customer-field-error">
                  {fieldErrors.openingBalance}
                </span>
              ) : (
                <span className="customer-field-hint">
                  What he already owes you. Use 0 if none (negative for advance).
                </span>
              )}
            </div>

            <div className="customer-field">
              <label htmlFor="customer-opening-date">
                Opening Balance Date
              </label>
              <div className="customer-input-wrap">
                <input
                  id="customer-opening-date"
                  type="date"
                  value={openingDate}
                  onChange={(event) => setOpeningDate(event.target.value)}
                  disabled={submitting}
                />
              </div>
            </div>
          </div>

          <div className="add-customer-grid-2">
            <div className="customer-field">
              <label htmlFor="customer-credit-limit">Credit Limit (Rs)</label>
              <div
                className={`customer-input-wrap ${
                  fieldErrors.creditLimit ? "customer-input-wrap--invalid" : ""
                }`}
              >
                <input
                  id="customer-credit-limit"
                  type="text"
                  inputMode="decimal"
                  value={creditLimit}
                  onChange={(event) => {
                    setCreditLimit(event.target.value);
                    if (fieldErrors.creditLimit) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        creditLimit: undefined,
                      }));
                    }
                  }}
                  placeholder="e.g. 200000"
                  disabled={submitting}
                />
              </div>
              {creditLimitWords && (
                <span className="customer-field-words">{creditLimitWords}</span>
              )}
              {fieldErrors.creditLimit ? (
                <span className="customer-field-error">
                  {fieldErrors.creditLimit}
                </span>
              ) : (
                <span className="customer-field-hint">
                  Leave blank for no limit.
                </span>
              )}
            </div>

            <div className="customer-field">
              <label htmlFor="customer-due-days">Default Due Days</label>
              <div
                className={`customer-input-wrap ${
                  fieldErrors.defaultDueDays
                    ? "customer-input-wrap--invalid"
                    : ""
                }`}
              >
                <input
                  id="customer-due-days"
                  type="number"
                  min={0}
                  step={1}
                  value={defaultDueDays}
                  onChange={(event) => {
                    setDefaultDueDays(event.target.value);
                    if (fieldErrors.defaultDueDays) {
                      setFieldErrors((prev) => ({
                        ...prev,
                        defaultDueDays: undefined,
                      }));
                    }
                  }}
                  disabled={submitting}
                />
              </div>
              {fieldErrors.defaultDueDays ? (
                <span className="customer-field-error">
                  {fieldErrors.defaultDueDays}
                </span>
              ) : (
                <span className="customer-field-hint">
                  Days until a new bill is due.
                </span>
              )}
            </div>
          </div>

          {formError && (
            <div className="error-message" role="alert">
              {formError}
            </div>
          )}

          <div className="add-customer-actions">
            <button
              type="submit"
              className="save-customer-btn"
              disabled={submitting}
            >
              {submitting ? "Saving Customer..." : "Save Customer"}
            </button>

            <Link to="/customers" className="cancel-customer-link">
              Cancel
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
