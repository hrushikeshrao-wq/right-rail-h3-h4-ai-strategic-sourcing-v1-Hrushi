"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BASE_PATH } from "@/lib/base-path";
import { rankSuppliers } from "@/lib/ranked-suppliers";
import { contactableOnly, type Supplier } from "@/lib/suppliers";
import { RfiAssuranceRail } from "@/components/rfi-assurance-rail";
import { RfiSuccessPopup } from "@/components/rfi-success-popup";
import { SupplierLogo } from "@/components/supplier-logo";

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const INITIAL_REQUIREMENTS = [
  "Brackets",
  "Stainless steel",
  "Progressive die stamping",
  "10,000+ parts",
];

const RECIPIENTS = [
  {
    id: "sri",
    name: "SRI Performance",
    email: "sales@sriperformance.com",
  },
  {
    id: "ronson",
    name: "Ronson Manufacturing",
    email: "",
  },
  {
    id: "arcade",
    name: "Arcade Metal Stamping",
    email: "",
  },
];

const MESSAGE_GUIDE =
  "Hello,\n\nDescribe the products, services or capabilities you need, quantities, materials and any questions you have.";

const DEMO_SUBJECT = "Stainless Steel Progressive Die Stamped Brackets";

const MORE_SUPPLIER_COUNT = 10;

function draftedRfiMessage(subject: string, requirements: string[]) {
  const lines = requirements.map((line) => line.trim()).filter(Boolean);
  const headline = subject.trim();
  if (!headline && lines.length === 0) return "";
  const blocks: string[] = [];
  if (headline) blocks.push(headline);
  if (lines.length > 0) {
    if (blocks.length > 0) blocks.push("");
    blocks.push("My requirements include...", ...lines);
  }
  return blocks.join("\n");
}

function requirementValue(line: string) {
  const split = line.indexOf(":");
  return (split === -1 ? line : line.slice(split + 1)).trim();
}

function requirementLabel(line: string) {
  const split = line.indexOf(":");
  return (split === -1 ? line : line.slice(0, split)).trim();
}

/** Requirement labels whose values show up in this supplier's capabilities. */
function matchingRequirements(supplier: Supplier, requirements: string[]) {
  const haystack = [supplier.description, supplier.name, ...supplier.capabilities, ...supplier.companyTypes]
    .join(" ")
    .toLowerCase();
  return requirements
    .filter((line) => {
      const value = requirementValue(line).toLowerCase();
      return value.length > 2 && haystack.includes(value);
    })
    .map(requirementLabel)
    .slice(0, 2);
}

export type RfiModalRecipient = {
  id: string;
  name: string;
  email?: string;
};

function twoDaysAheadValue() {
  const date = new Date();
  date.setDate(date.getDate() + 2);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function requirementRowTops(pills: HTMLElement[]) {
  const tops: number[] = [];
  for (const pill of pills) {
    const top = pill.getBoundingClientRect().top;
    if (tops.every((row) => Math.abs(row - top) > 2)) tops.push(top);
  }
  return tops.sort((left, right) => left - right);
}

function RequirementPills({
  requirements,
  onRemove,
}: {
  requirements: string[];
  onRemove: (requirement: string) => void;
}) {
  const pillsRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(requirements.length);
  const [containerWidth, setContainerWidth] = useState(0);

  useLayoutEffect(() => {
    const root = pillsRef.current;
    if (!root) return;
    const observer = new ResizeObserver(() => setContainerWidth(root.clientWidth));
    observer.observe(root);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const root = pillsRef.current;
    if (!root || expanded) return;
    const pills = [...root.querySelectorAll<HTMLElement>("[data-req-pill]")];
    pills.forEach((pill) => {
      pill.hidden = false;
    });
    const tops = requirementRowTops(pills);
    const count =
      tops.length <= 2
        ? pills.length
        : pills.filter((pill) => pill.getBoundingClientRect().top <= tops[1] + 2).length;
    pills.forEach((pill, index) => {
      pill.hidden = index >= count;
    });
    setVisibleCount(count);
  }, [requirements, expanded, containerWidth]);

  const hiddenCount = expanded ? 0 : Math.max(0, requirements.length - visibleCount);

  return (
    <>
      <div className="rfi-req-pills" ref={pillsRef}>
        {requirements.map((requirement, index) => (
          <span
            className="rfi-req"
            data-req-pill=""
            hidden={!expanded && index >= visibleCount}
            key={requirement}
          >
            {requirement}
            <button
              type="button"
              aria-label={`Remove ${requirement}`}
              onClick={() => onRemove(requirement)}
            >
              <CloseIcon />
            </button>
          </span>
        ))}
      </div>
      {hiddenCount > 0 ? (
        <button type="button" className="rfi-req-more" onClick={() => setExpanded(true)}>
          +{hiddenCount} more
        </button>
      ) : null}
    </>
  );
}

type RfiEmailModalProps = {
  open: boolean;
  onClose: () => void;
  /** Font variable classes for the Guided artifact type system. */
  className?: string;
  /** Selected suppliers for the To row. The demo list is used when omitted. */
  recipients?: RfiModalRecipient[];
  /** Requirement tags under the message. The demo list is used when omitted. */
  requirements?: string[];
  /** Subject line. The demo subject is used when omitted. */
  subject?: string;
  /** Extra matches for the right rail. Ranked from the buyer's requirements when omitted. */
  suggestions?: Supplier[];
  /** Called when the buyer adds a recommended supplier to this email. */
  onAddSuggestion?: (supplier: Supplier) => void;
};

/**
 * Option 5 of the modal prototype. Starts as a copy of Option 3 so it can
 * diverge without changing Options 0–4.
 */
export function RfiEmailModalOption5({
  open,
  onClose,
  className,
  recipients: recipientSeed,
  requirements: requirementSeed,
  subject,
  suggestions,
  onAddSuggestion,
}: RfiEmailModalProps) {
  const requestSubject = subject?.trim() ? subject : DEMO_SUBJECT;
  const [requirements, setRequirements] = useState(requirementSeed ?? INITIAL_REQUIREMENTS);
  const [recipients, setRecipients] = useState(recipientSeed ?? RECIPIENTS);
  const [reachOut, setReachOut] = useState(true);
  const [confidenceOpen, setConfidenceOpen] = useState(false);
  const [requirementsOpen, setRequirementsOpen] = useState(true);
  const [verified, setVerified] = useState(false);
  const [message, setMessage] = useState("");
  const [replyBy, setReplyBy] = useState(twoDaysAheadValue);
  const [files, setFiles] = useState<File[]>([]);
  const [sent, setSent] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [messageError, setMessageError] = useState(false);
  const [flyoutBox, setFlyoutBox] = useState({ left: 24, bottom: 88, width: 320 });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messageRef = useRef<HTMLTextAreaElement>(null);
  const infoRef = useRef<HTMLButtonElement>(null);
  const hideConfidenceTimer = useRef(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setRecipients(recipientSeed ?? RECIPIENTS);
      setRequirements(requirementSeed ?? INITIAL_REQUIREMENTS);
      setSent(false);
      setVerified(false);
      setMessage(
        draftedRfiMessage(requestSubject, requirementSeed ?? INITIAL_REQUIREMENTS),
      );
      setFiles([]);
      setConsentError(false);
      setMessageError(false);
      setConfidenceOpen(false);
      setRequirementsOpen(true);
    }
  }
  const supplierCount = recipients.length;

  function showConfidence() {
    window.clearTimeout(hideConfidenceTimer.current);
    setConfidenceOpen(true);
  }

  function hideConfidence() {
    hideConfidenceTimer.current = window.setTimeout(() => setConfidenceOpen(false), 120);
  }

  useLayoutEffect(() => {
    if (!open || !confidenceOpen || !infoRef.current) return;
    const dialog = infoRef.current.closest(".rfi-dialog");
    if (!dialog) return;
    const icon = infoRef.current.getBoundingClientRect();
    const box = dialog.getBoundingClientRect();
    const width = Math.min(340, Math.max(240, box.width - 32));
    const left = Math.min(Math.max(16, icon.right - box.left - width), Math.max(16, box.width - width - 16));
    const bottom = Math.max(16, box.bottom - icon.top + 8);
    setFlyoutBox({ left, bottom, width });
  }, [open, confidenceOpen]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (confidenceOpen) {
        setConfidenceOpen(false);
        return;
      }
      onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, confidenceOpen]);

  if (!open) return null;

  function sendEmail() {
    if (sent) return;
    const missingConsent = !verified;
    const missingMessage = message.trim().length === 0;
    const missingRecipients = supplierCount === 0;
    setConsentError(missingConsent);
    setMessageError(missingMessage);
    if (missingMessage) messageRef.current?.focus();
    if (missingConsent || missingMessage || missingRecipients) return;
    setSent(true);
  }

  if (sent) {
    return (
      <div className="rfi-scrim" role="presentation" onClick={onClose}>
        <RfiSuccessPopup
          className={[className, "rfi-success-option-5"].filter(Boolean).join(" ")}
          subject={requestSubject}
          supplierCount={supplierCount}
          requirements={requirements}
          reachOut={reachOut}
          layout="split"
          onClose={onClose}
        />
      </div>
    );
  }

  return (
    <div className="rfi-scrim" role="presentation" onClick={onClose}>
      <div
        className={className ? `rfi-dialog ${className}` : "rfi-dialog"}
        data-modal-option="5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="rfi-email-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="rfi-main">
          <p className="rfi-kicker">
            <PlaneIcon />
            New request for information
          </p>
          <h2 id="rfi-email-title" className="rfi-title">
            Email {supplierCount} supplier{supplierCount === 1 ? "" : "s"}
          </h2>

          <div className="rfi-card">
            <div className="rfi-row">
              <span className="rfi-row-label">From</span>
              <span className="rfi-from">
                <span className="rfi-initials" aria-hidden="true">
                  JL
                </span>
                <strong>Jordan Lee</strong>
                <span className="rfi-email">jordan.lee@gmail.com</span>
              </span>
            </div>

            <div className="rfi-row rfi-row-to">
              <span className="rfi-row-label">To</span>
              <div className="rfi-pills">
                {recipients.map((recipient) => (
                  <span className="rfi-pill" key={recipient.id}>
                    <RecipientMark id={recipient.id} name={recipient.name} />
                    <span className="rfi-pill-name">{recipient.name}</span>
                    {recipient.email ? (
                      <span className="rfi-pill-email">{recipient.email}</span>
                    ) : null}
                    <button
                      type="button"
                      className="rfi-pill-x"
                      aria-label={`Remove ${recipient.name}`}
                      disabled={sent}
                      onClick={() =>
                        setRecipients((current) => current.filter((item) => item.id !== recipient.id))
                      }
                    >
                      <CloseIcon />
                    </button>
                  </span>
                ))}
              </div>
            </div>

            <div className="rfi-row">
              <span className="rfi-row-label">Subject</span>
              <strong className="rfi-subject">{requestSubject}</strong>
            </div>

            <label className={`rfi-body${messageError ? " is-invalid" : ""}`}>
              <span className="rfi-sr">Your request</span>
              <textarea
                ref={messageRef}
                value={message}
                rows={6}
                placeholder={MESSAGE_GUIDE}
                aria-invalid={messageError}
                disabled={sent}
                onChange={(event) => {
                  setMessage(event.target.value);
                  if (event.target.value.trim()) setMessageError(false);
                }}
              />
            </label>

            {files.length > 0 ? (
              <div className="rfi-files">
                <p className="rfi-files-label">Attachments ({files.length})</p>
                <ul>
                  {files.map((file) => (
                    <li key={`${file.name}-${file.size}`}>
                      <ClipIcon />
                      <span className="rfi-file-name">{file.name}</span>
                      <span className="rfi-file-size">{formatFileSize(file.size)}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${file.name}`}
                        disabled={sent}
                        onClick={() => setFiles((current) => current.filter((item) => item !== file))}
                      >
                        <CloseIcon />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="rfi-tools">
              <div className="rfi-tools-primary">
              <button type="button" className="rfi-tool rfi-tool-attach" disabled={sent} onClick={() => fileInputRef.current?.click()}>
                <ClipIcon />
                Attach files
              </button>
              <input
                ref={fileInputRef}
                className="rfi-sr"
                type="file"
                multiple
                onChange={(event) => {
                  const next = Array.from(event.target.files ?? []);
                  if (next.length) setFiles((current) => [...current, ...next]);
                  event.target.value = "";
                }}
              />
              <span className="rfi-tool-divider" aria-hidden="true" />
              <label className="rfi-tool rfi-tool-reply">
                <span>Reply by</span>
                <span className="rfi-reply-field">
                  <input
                    type="date"
                    value={replyBy}
                    disabled={sent}
                    onChange={(event) => setReplyBy(event.target.value)}
                  />
                  <CalendarIcon />
                </span>
              </label>
              </div>
              <span className="rfi-tool-divider rfi-confidence-divider" aria-hidden="true" />
              <span className="rfi-tool rfi-confidence-toggle">
                <button
                  type="button"
                  className="rfi-switch"
                  role="switch"
                  aria-checked={reachOut}
                  aria-labelledby="rfi-confidence-toggle-label"
                  disabled={sent}
                  onClick={() => setReachOut((current) => !current)}
                >
                  <span className="rfi-switch-knob" />
                </button>
                <span id="rfi-confidence-toggle-label">Contact with Confidence</span>
                <button
                  ref={infoRef}
                  type="button"
                  className="rfi-confidence-info"
                  aria-label="About Contact with Confidence"
                  aria-expanded={confidenceOpen}
                  aria-controls="rfi-confidence-flyout"
                  disabled={sent}
                  onMouseEnter={showConfidence}
                  onMouseLeave={hideConfidence}
                  onFocus={showConfidence}
                  onBlur={hideConfidence}
                >
                  <InfoIcon />
                </button>
              </span>
            </div>
          </div>
          {sent ? (
            <p className="rfi-sent" role="status">
              Email sent to {supplierCount} supplier{supplierCount === 1 ? "" : "s"}.
            </p>
          ) : null}
        </div>

        <aside className="rfi-side rfi-recommend" aria-label="Recommended suppliers">
          <button type="button" className="rfi-close" aria-label="Close" onClick={onClose}>
            <CloseIcon />
          </button>
          <h3>Recommended suppliers</h3>
          <p className="rfi-side-lead">More suppliers who match the requirements on this request.</p>
          <div className="rfi-reqs">
            <button
              type="button"
              className="rfi-reqs-toggle"
              aria-expanded={requirementsOpen}
              aria-controls="rfi-attached-requirements"
              onClick={() => setRequirementsOpen((current) => !current)}
            >
              <span>
                {requirements.length} requirement{requirements.length === 1 ? "" : "s"} attached
              </span>
              <ChevronIcon />
            </button>
            {requirementsOpen ? (
              <div id="rfi-attached-requirements">
                <RequirementPills
                  requirements={requirements}
                  onRemove={(requirement) =>
                    setRequirements((current) => current.filter((item) => item !== requirement))
                  }
                />
              </div>
            ) : null}
          </div>
          <hr className="rfi-recommend-rule" />
          <RecommendedSuppliers
            requirements={requirements}
            recipients={recipients}
            suggestions={suggestions}
            disabled={sent}
            onAdd={(supplier) => {
              setRecipients((current) =>
                current.some((item) => item.id === supplier.id)
                  ? current
                  : [...current, { id: supplier.id, name: supplier.name }],
              );
              onAddSuggestion?.(supplier);
            }}
          />
        </aside>
        {confidenceOpen ? (
          <>
            <div
              className="rfi-confidence-flyout"
              id="rfi-confidence-flyout"
              role="dialog"
              aria-label="Contact with Confidence"
              style={{ left: flyoutBox.left, bottom: flyoutBox.bottom, width: flyoutBox.width }}
              onMouseEnter={showConfidence}
              onMouseLeave={hideConfidence}
            >
              <button
                type="button"
                className="rfi-close"
                aria-label="Close Contact with Confidence details"
                onClick={() => setConfidenceOpen(false)}
              >
                <CloseIcon />
              </button>
              <ConfidenceDetails />
            </div>
          </>
        ) : null}
        <div className="rfi-footer">
          <label className={`rfi-consent${consentError ? " is-invalid" : ""}`}>
            <input
              type="checkbox"
              checked={verified}
              disabled={sent}
              onChange={(event) => {
                setVerified(event.target.checked);
                if (event.target.checked) setConsentError(false);
              }}
            />
            <span>I verify that no confidential or export-controlled data was uploaded or entered in this project.</span>
          </label>
          <button type="button" className="rfi-send" disabled={sent || supplierCount === 0} onClick={sendEmail}>
            <PlaneIcon />
            {sent
              ? "Email sent"
              : `Send email to ${supplierCount} supplier${supplierCount === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}

function RecommendedSuppliers({
  requirements,
  recipients,
  suggestions,
  disabled,
  onAdd,
}: {
  requirements: string[];
  recipients: { id: string }[];
  suggestions?: Supplier[];
  disabled: boolean;
  onAdd: (supplier: Supplier) => void;
}) {
  const chosen = new Set(recipients.map((recipient) => recipient.id));
  const source =
    suggestions ??
    contactableOnly(rankSuppliers([], "Stamping Services")).slice(0, MORE_SUPPLIER_COUNT + chosen.size);
  const suppliers = source.filter((supplier) => !chosen.has(supplier.id)).slice(0, MORE_SUPPLIER_COUNT);

  if (suppliers.length === 0) {
    return <p className="rfi-recommend-empty">Everyone who matches these requirements is already on this email.</p>;
  }

  return (
    <ul className="rfi-recommend-list">
      {suppliers.map((supplier) => {
        const matches = matchingRequirements(supplier, requirements);
        return (
          <li key={supplier.id}>
            <span className="rfi-recommend-mark" aria-hidden="true">
              <SupplierLogo name={supplier.name} size={32} />
            </span>
            <span className="rfi-recommend-copy">
              <strong>{supplier.name}</strong>
              <span>
                {supplier.city}, {supplier.state}
                {matches.length > 0 ? ` · Matches ${matches.join(" & ")}` : ""}
              </span>
            </span>
            <button
              type="button"
              aria-label={`Add ${supplier.name}`}
              disabled={disabled}
              onClick={() => onAdd(supplier)}
            >
              Add
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ConfidenceDetails() {
  return (
    <>
      <span className="rfi-rep">
        <span className="rfi-rep-frame">
          <img className="rfi-rep-photo" src={`${BASE_PATH}/rfi-modal/kevin-portrait.png`} alt="" />
        </span>
        <span className="rfi-rep-badge" aria-hidden="true">
          <ShieldIcon />
        </span>
      </span>
      <p className="rfi-rep-name">Kevin Babcock</p>
      <p className="rfi-rep-role">Thomas Sales Team</p>
      <h3>Contact with Confidence</h3>
      <p className="rfi-side-lead">Get a response from suppliers or our team will make it right</p>
      <RfiAssuranceRail>
        <li>
          <span className="rfi-assure-icon" aria-hidden="true">
            <ClockIcon />
          </span>
          <span>
            <strong>Guaranteed Response</strong>
            Get a quality response for your project within 48 hours
          </span>
        </li>
        <li>
          <span className="rfi-assure-icon" aria-hidden="true">
            <PeopleIcon />
          </span>
          <span>
            <strong>Professional Intros</strong>
            Our team will connect you with suppliers that match your needs
          </span>
        </li>
        <li>
          <span className="rfi-assure-icon" aria-hidden="true">
            <ShieldIcon />
          </span>
          <span>
            <strong>Private &amp; Secure</strong>
            We never share your information with suppliers without your consent.
          </span>
        </li>
      </RfiAssuranceRail>
      <img className="rfi-wordmark" src={`${BASE_PATH}/logos/thomas-logo.svg`} alt="Thomas" />
    </>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 6.5 8 10l4-3.5"
      />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path fill="currentColor" d="M7.2 7.1h1.6V12H7.2zM7.2 4.2h1.6v1.6H7.2z" />
    </svg>
  );
}

function PlaneIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
        d="M14.4 1.6 1.7 6.7l4.3 1.6 1.6 4.4L14.4 1.6Z"
      />
      <path fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" d="M6 8.3 14.1 1.9" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        d="M4 4l8 8M12 4l-8 8"
      />
    </svg>
  );
}

function ClipIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        d="M6.2 8.6 10 4.8a2.2 2.2 0 0 1 3.1 3.1l-5 5a3.2 3.2 0 0 1-4.5-4.5l4.8-4.8"
      />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <rect x="2.2" y="3.2" width="11.6" height="10.2" rx="1.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" d="M2.2 6.4h11.6M5.2 2.2v2.2M10.8 2.2v2.2" />
    </svg>
  );
}

function ShieldIcon({ tone }: { tone?: "gold" }) {
  const fill = tone === "gold" ? "var(--rfi-gold)" : "currentColor";
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path
        fill={fill}
        d="M8 1.4 13 3.2v4.4c0 3-2 5.2-5 6.6-3-1.4-5-3.6-5-6.6V3.2L8 1.4Z"
      />
      <path
        fill="none"
        stroke="#fff"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5.4 7.7 7.2 9.4l3.3-3.4"
      />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 20 20">
      <circle cx="10" cy="10" r="7.2" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" d="M10 6.2V10l2.4 1.6" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 20 20">
      <circle cx="7.2" cy="7.2" r="2.1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="13" cy="7.6" r="1.7" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        d="M3.4 14.2c.5-2 2-3.1 3.8-3.1s3.3 1.1 3.8 3.1M12 11.2c1.3.1 2.4.8 2.9 2.2"
      />
    </svg>
  );
}

function RecipientMark({ id, name }: { id: string; name: string }) {
  if (id !== "sri" && id !== "ronson" && id !== "arcade") {
    return (
      <span className="rfi-mark" aria-hidden="true">
        <SupplierLogo name={name} size={18} />
      </span>
    );
  }
  if (id === "sri") {
    return (
      <span className="rfi-mark rfi-mark-sri" aria-hidden="true">
        <svg viewBox="0 0 16 16">
          <path fill="#c81e1e" d="M2 12.5 8 2.5l6 10H2Z" />
          <path fill="#1c1c1c" d="M6.2 10.2h3.6L8 7.2l-1.8 3Z" />
        </svg>
      </span>
    );
  }
  return (
    <span className="rfi-mark rfi-mark-ronson" aria-hidden="true">
      <svg viewBox="0 0 16 16">
        <rect width="16" height="16" rx="2" fill="#1d4ed8" />
        <path fill="#fff" d="M3 11.5V4.5h2.1l2.9 4.2V4.5H10v7H8L5.1 7.2v4.3H3Z" />
      </svg>
    </span>
  );
}
