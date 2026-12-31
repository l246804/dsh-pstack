/** Shared controls for the pstack client surfaces. */

import {
  useId,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
  type Ref,
} from "react";
import {
  Button as PrimitiveButton,
  IconChevronDownOutlineRegular,
  Menu,
  StateDot,
  Switch as PrimitiveSwitch,
  type MenuItem,
} from "@deepseek-ai/dsh-client-ui-primitives/client";
import { IconAlert, IconInfo } from "./icons.tsx";

export { PrimitiveButton as Button, PrimitiveSwitch as Switch };
export { Input } from "@deepseek-ai/dsh-client-ui-primitives/client";
export { SegmentedTabs } from "@deepseek-ai/dsh-client-ui-primitives/client";

export interface IconButtonProps extends ComponentProps<typeof PrimitiveButton> {
  readonly label: string;
  readonly children: ReactNode;
}

export function IconButton(props: IconButtonProps): ReactElement {
  const { label, children, ...rest } = props;
  return (
    <PrimitiveButton variant="outline" size="sm" {...rest} aria-label={label} title={label}>
      {children}
    </PrimitiveButton>
  );
}

export function Spinner({ size = 14 }: { readonly size?: number }): ReactElement {
  return <StateDot state="ongoing" size={size} />;
}

export function Loading({ children }: { children?: ReactNode }): ReactElement {
  return (
    <div className="pstack-row pstack-loading">
      <Spinner />
      {children}
    </div>
  );
}

export function Notice({
  tone,
  children,
  ref,
}: {
  tone?: "error";
  children: ReactNode;
  ref?: Ref<HTMLDivElement>;
}): ReactElement {
  return (
    <div
      ref={ref}
      className="pstack-notice"
      data-tone={tone}
      role={tone === "error" ? "alert" : "note"}
    >
      {tone === "error" ? <IconAlert size={14} /> : <IconInfo size={14} />}
      <div className="pstack-copy">{children}</div>
    </div>
  );
}

export function SelectField({
  label,
  "aria-label": ariaLabel,
  value,
  items,
  disabled,
  onChange,
}: {
  label: string;
  "aria-label"?: string;
  value: string;
  items: readonly MenuItem[];
  disabled?: boolean;
  onChange: (value: string) => void;
}): ReactElement {
  const id = useId();
  const [open, setOpen] = useState(false);
  const selected = items.find((item) => item.id === value);
  return (
    <div className="pstack-field">
      <label id={`${id}-label`} htmlFor={id} className="pstack-caption">
        {label}
      </label>
      <Menu
        open={open}
        portal
        maxVisibleRows={8}
        minWidthFromAnchor
        autoFocus
        selectedId={value}
        items={items}
        onClose={() => setOpen(false)}
        onSelect={(next) => {
          setOpen(false);
          onChange(next);
        }}
        anchor={
          <PrimitiveButton
            id={id}
            variant="outline"
            className="pstack-select"
            disabled={disabled}
            aria-label={ariaLabel}
            aria-labelledby={ariaLabel === undefined ? `${id}-label ${id}-value` : undefined}
            aria-describedby={ariaLabel === undefined ? undefined : `${id}-value`}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <span id={`${id}-value`} className="pstack-copy pstack-file-path">
              {selected?.label ?? value}
            </span>
            <IconChevronDownOutlineRegular size={16} />
          </PrimitiveButton>
        }
      />
    </div>
  );
}

export function SettingGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}): ReactElement {
  const headingId = useId();
  return (
    <section className="pstack-setting-group" aria-labelledby={headingId}>
      <h3 id={headingId}>{title}</h3>
      <div className="pstack-card pstack-setting-card">{children}</div>
    </section>
  );
}

export function SettingRow({
  title,
  description,
  error,
  stacked = false,
  children,
}: {
  title: string;
  description: string;
  error?: string;
  stacked?: boolean;
  children: ReactNode;
}): ReactElement {
  return (
    <div
      className={
        stacked ? "pstack-setting-item pstack-setting-item-stacked" : "pstack-setting-item"
      }
    >
      <div className="pstack-setting-copy">
        <div>{title}</div>
        <p className="pstack-description">{description}</p>
        {error === undefined ? null : (
          <p className="pstack-description" role="alert">
            {error}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
