import { Suspense, lazy, useState, type ReactNode } from "react";
import { Coins, Plus } from "lucide-react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { defineText } from "../../i18n";
import "./credits.css";

const TopUpDialog = lazy(() => import("./TopUpDialog"));

const text = defineText({
  vi: {
    short: (required: number, available: number) => `Không đủ tín dụng: cần ${required}, còn ${available}.`,
    view: "Xem tín dụng AI",
    topUp: "Nạp tín dụng",
  },
  en: {
    short: (required: number, available: number) => `Not enough credits: ${required} needed, ${available} left.`,
    view: "View AI credits",
    topUp: "Top up credits",
  },
});

/**
 * The one "not enough credits" line of every Teacher AI screen: the shortfall and a link to /credits. `topUpSlot` is
 * where a custom "Nạp tín dụng" action can be supplied; by default it renders a "Nạp tín dụng" button opening
 * TopUpDialog (loaded lazily so the credit bundle check stays satisfied). Renders an inline <span> so it fits inside
 * a sentence, a notice or a <p>. Default export: other features load it on demand through `TeacherAiPanel`
 * (credits-view.test.ts keeps static imports of the credit modules out of shared code).
 */
export default function CreditShortNotice({ required, available, topUpSlot }: { required: number; available: number; topUpSlot?: ReactNode }) {
  const t = text();
  const [open, setOpen] = useState(false);

  return (
    <span className="credit-short-notice" data-testid="credit-short-notice">
      <span>{t.short(required, available)}</span>{" "}
      <Link className="credit-short-link" to="/credits">
        <Coins size={14} aria-hidden="true" /> {t.view}
      </Link>
      {topUpSlot !== undefined ? (
        topUpSlot
      ) : (
        <>
          <button type="button" className="credit-short-topup" onClick={() => setOpen(true)}>
            <Plus size={14} aria-hidden="true" /> {t.topUp}
          </button>
          {/* Portal: this notice often sits inside a <p>, which cannot contain the dialog's block elements. */}
          {open &&
            createPortal(
              <Suspense fallback={null}>
                <TopUpDialog open={open} onClose={() => setOpen(false)} />
              </Suspense>,
              document.body,
            )}
        </>
      )}
    </span>
  );
}
