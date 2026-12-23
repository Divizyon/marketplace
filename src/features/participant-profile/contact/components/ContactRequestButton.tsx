"use client";

import { Mail } from "lucide-react";
import { type ComponentProps, useCallback, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { Sheet } from "@/shared/ui/Sheet";
import actions from "../../components/profile_actions.module.css";
import { ContactRequestForm } from "./ContactRequestForm";

/** Profildeki "İletişim isteği gönder" düğmesi (T-194); form ortak sayfada (Sheet) açılır. */
export function ContactRequestButton(props: ComponentProps<typeof ContactRequestForm>) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Button variant="secondary" className={actions.inverse} onClick={() => setOpen(true)}>
        <Mail size={18} aria-hidden />
        İletişim isteği gönder
      </Button>
      <Sheet open={open} onClose={close} title="İletişime geç">
        <ContactRequestForm {...props} />
      </Sheet>
    </>
  );
}
