import React from "react";
import { AlertTriangle, CheckCircle2, ShieldCheck } from "lucide-react";
import { LocalizedContent, useLanguage } from "../../context/LanguageContext";

export default function ProvenanceBadge({ sourceType, verificationStatus, sourceName }) {
  const { language, t } = useLanguage();

  if (sourceType === "imported_csv") {
    return (
      <LocalizedContent language={language}><span
        title={sourceName}
        className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900"
      >
        <AlertTriangle className="h-3.5 w-3.5" />
        Imported CSV • Unverified
      </span></LocalizedContent>
    );
  }

  if (sourceType === "official_api" && verificationStatus === "verified") {
    return (
      <LocalizedContent language={language}><span
        title={sourceName}
        className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800"
      >
        <ShieldCheck className="h-3.5 w-3.5" />
        {t("common.verifiedOfficial")}
      </span></LocalizedContent>
    );
  }

  if (verificationStatus === "verified") {
    return (
      <LocalizedContent language={language}><span
        title={sourceName}
        className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-semibold text-teal-800"
      >
        <CheckCircle2 className="h-3.5 w-3.5" />
        {t("common.verifiedAdmin")}
      </span></LocalizedContent>
    );
  }

  return (
    <LocalizedContent language={language}><span
      title={sourceName}
      className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800"
    >
      <AlertTriangle className="h-3.5 w-3.5" />
      {t("common.pendingVerification")}
    </span></LocalizedContent>
  );
}
