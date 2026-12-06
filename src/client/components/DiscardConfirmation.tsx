/**
 * A discard confirmation built from the DSH `Modal` primitive.
 *
 * Callers ask before discarding unsaved edits on a navigation or reload.
 */

import { useCallback, useState, type ReactElement } from "react";
import { Modal } from "@deepseek-ai/dsh-client-ui-primitives/client";

import { Button } from "./ui.tsx";
import type { PstackTranslations } from "../locales/index.ts";

export interface DiscardConfirmation {
  /** Run the action after the user confirms; shows the dialog first. */
  readonly request: (action: () => void) => void;
  readonly dialog: ReactElement | null;
}

/** Track one pending discard action and render its confirmation dialog. */
export function useDiscardConfirm({ common, roles }: PstackTranslations): DiscardConfirmation {
  const [pending, setPending] = useState<(() => void) | undefined>(undefined);

  const request = useCallback((action: () => void) => {
    setPending(() => action);
  }, []);

  const cancel = useCallback(() => {
    setPending(undefined);
  }, []);

  const confirm = useCallback(() => {
    const action = pending;
    setPending(undefined);
    action?.();
  }, [pending]);

  const dialog =
    pending === undefined ? null : (
      <Modal
        open
        tone="warning"
        title={roles("discardTitle")}
        description={roles("confirmDiscardChanges")}
        closeLabel={common("close")}
        onClose={cancel}
        footer={
          <>
            <Button variant="outline" onClick={cancel}>
              {common("cancel")}
            </Button>
            <Button variant="primary" className="pstack-danger-primary" onClick={confirm}>
              {roles("discardConfirm")}
            </Button>
          </>
        }
      />
    );

  return { request, dialog };
}
