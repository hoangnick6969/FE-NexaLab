import type { ReactNode } from "react";
import { Coins } from "lucide-react";
import { Link } from "react-router-dom";
import { defineText } from "../../i18n";
import "./credits.css";

const text = defineText({
  vi: {
    short: (required: number, available: number) => `Không đủ tín dụng: cần ${required}, còn ${available}.`,
    view: "Xem tín dụng AI",
  },
  en: {
    short: (required: number, available: number) => `Not enough credits: ${required} needed, ${available} left.`,
    view: "View AI credits",
  },
});

/**
 * The one "not enough credits" line of every Teacher AI screen: the shortfall and a link to /credits. `topUpSlot` is
 * where a "Nạp tín dụng" action can be added later (credit top-up) without touching each screen. Renders an inline
 * <span> so it fits inside a sentence, a notice or a <p>. Default export: other features load it on demand through
 * `TeacherAiPanel` (credits-view.test.ts keeps static imports of the credit modules out of shared code).
 */
export default function CreditShortNotice({ required, available, topUpSlot }: { required: number; available: number; topUpSlot?: ReactNode }) {
  const t = text();
  return (
    <span className="credit-short-notice" data-testid="credit-short-notice">
      <span>{t.short(required, available)}</span>{" "}
      <Link className="credit-short-link" to="/credits">
        <Coins size={14} aria-hidden="true" /> {t.view}
      </Link>
      {topUpSlot}
    </span>
  );
}
