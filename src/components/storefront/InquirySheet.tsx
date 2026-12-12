"use client";

import React, { useEffect, useState } from "react";
import { Sheet } from "@/components/ui/Sheet";
import { QuickInquiryForm } from "./QuickInquiryForm";

interface InquiryPrefill {
  category?: string;
  partCode?: string;
  note?: string;
}

export function InquirySheet() {
  const [open, setOpen] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [prefill, setPrefill] = useState<InquiryPrefill>({});

  // Katalog kartı / hızlı görünüm "Fiyat Talep Et"e bastığında panel açılır.
  useEffect(() => {
    function onOpen() {
      setOpen(true);
    }

    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<InquiryPrefill>).detail;
      if (!detail) return;
      setPrefill({
        category: detail.category,
        partCode: detail.partCode,
        note: detail.note,
      });
      setNonce((current) => current + 1);
    }

    window.addEventListener("obp:open-inquiry", onOpen);
    window.addEventListener("obp:prefill", onPrefill);
    return () => {
      window.removeEventListener("obp:open-inquiry", onOpen);
      window.removeEventListener("obp:prefill", onPrefill);
    };
  }, []);

  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      title="Fiyat Talebi"
      description="Telefonunuzu bırakın; test onaylı fiyatı SMS ile gönderelim."
      side="bottom"
      disableDrag={false}
      bodyClassName="space-y-4"
      closeLabel="Fiyat talebi panelini kapat"
    >
      <QuickInquiryForm
        instanceId="katalog-talep"
        embedded
        prefillCategory={prefill.category}
        prefillPartCode={prefill.partCode}
        prefillNote={prefill.note}
        prefillNonce={nonce}
      />
    </Sheet>
  );
}
