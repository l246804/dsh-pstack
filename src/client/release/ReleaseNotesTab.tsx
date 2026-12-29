/** Release-notes tab inside the pstack configuration dialog, identical to the upgrade dialog reader. */

import { useState, useSyncExternalStore, type ReactElement } from "react";

import type { ReleaseNotesLanguage } from "../../release-notes/format.ts";
import { ReleaseNotesContent, releaseCatalogT } from "./ReleaseNotesContent.tsx";
import { resolveDefaultLanguage, type ReleaseNotesApi } from "./types.ts";

export interface ReleaseNotesTabProps {
  readonly api: ReleaseNotesApi;
  readonly subscribeLocale: (listener: () => void) => () => void;
  readonly getActiveLocale: () => string;
}

export function ReleaseNotesTab(props: ReleaseNotesTabProps): ReactElement {
  const { api, subscribeLocale, getActiveLocale } = props;
  const activeLocale = useSyncExternalStore(subscribeLocale, getActiveLocale, getActiveLocale);
  const [override, setOverride] = useState<ReleaseNotesLanguage | null>(null);
  const language = override ?? resolveDefaultLanguage(activeLocale);

  return (
    <ReleaseNotesContent
      api={api}
      language={language}
      onLanguageChange={setOverride}
      t={releaseCatalogT(language)}
    />
  );
}
