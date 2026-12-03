import { useEffect, useId, useRef, useState, type ReactElement } from "react";
import { flushSync } from "react-dom";
import {
  Button,
  IconChevronDownOutlineRegular,
  IconInfoOutlineRegular,
  IconSparkleRegular,
  Menu,
  MenuGroup,
  MenuSurface,
  observeStickyMenuGroups,
  pointerModality,
} from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { PropsLocale, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { InputState } from "@deepseek-ai/dsh-client-ui-conversation/client";
import { SKILL_GROUPS, type ManualSkillName } from "../skills/catalogue.ts";
import { insertManualSkill, matchingSkills } from "../skills/picker.ts";
import { showToast } from "../lib/toast.ts";
import type {} from "../locales/index.ts";

export function ManualSkillPicker({
  useInput,
  inputActions,
  t,
}: PropsRuntime<"conversation.input.left"> & PropsLocale<"pstack.skills">): ReactElement {
  const input: InputState = useInput((state: InputState) => state);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [touch, setTouch] = useState(false);
  const [description, setDescription] = useState<ManualSkillName | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);
  const owner = useRef<{ name: ManualSkillName; source: "hover" | "focus" | "touch" } | null>(null);
  const descriptionId = useId();
  const anchorName = `--pstack-skill-${descriptionId.replace(/[^\w-]/gu, "")}`;
  const trigger = useRef<HTMLButtonElement>(null);
  const firstRow = useRef<HTMLDivElement>(null);
  const available = input.phase === "plain";
  const matches = matchingSkills(query, t);

  const clearDescription = () => {
    if (pending.current !== null) clearTimeout(pending.current);
    pending.current = null;
    owner.current = null;
    setDescription(null);
  };
  const preview = (name: ManualSkillName, source: "hover" | "focus" | "touch") => {
    clearDescription();
    owner.current = { name, source };
    if (source === "touch") setDescription(name);
    else
      pending.current = setTimeout(
        () => {
          pending.current = null;
          setDescription(name);
        },
        source === "hover" ? 300 : 120,
      );
  };
  const leave = (name: ManualSkillName, source: "hover" | "focus") => {
    if (owner.current?.name === name && owner.current.source === source) clearDescription();
  };
  useEffect(() => {
    // Search, dismissal and input locking must also cancel a pending dwell.
    clearDescription();
    return () => {
      if (pending.current !== null) clearTimeout(pending.current);
    };
  }, [open, query, available]);

  useEffect(() => {
    const viewport = firstRow.current?.closest("[data-menu-group]")?.parentElement;
    if (viewport) return observeStickyMenuGroups(viewport);
  }, [open, query, available]);

  useEffect(() => {
    if (!open || !touch) return;
    const useKeyboard = (event: KeyboardEvent) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End", "Tab"].includes(event.key)) return;
      const focused = document.activeElement;
      const row = focused
        ?.closest(".pstack-skill-row")
        ?.querySelector<HTMLButtonElement>("[role='menuitem']");
      // Remove touch-only buttons before Menu's document key handler enumerates
      // its next stop, including when a tablet gains a physical keyboard.
      flushSync(() => setTouch(false));
      if (row && focused !== row) row.focus();
    };
    document.addEventListener("keydown", useKeyboard, true);
    return () => document.removeEventListener("keydown", useKeyboard, true);
  }, [open, touch]);

  // InputActions has no focus action. Focus this composer's editable root before
  // insertion so Lexical also moves the DOM caret after the inserted command.
  const editor = () =>
    trigger.current
      ?.closest("[data-conversation-region='composer']")
      ?.querySelector<HTMLElement>("[contenteditable='true']");

  const select = (name: ManualSkillName) => {
    const target = editor();
    if (target === null || target === undefined) {
      showToast({ tone: "error", text: t("unavailable") });
      return;
    }
    target.focus({ preventScroll: true });
    if (!insertManualSkill(name, input, inputActions)) {
      showToast({ tone: "error", text: t("insertFailed") });
      return;
    }
    setOpen(false);
  };

  return (
    <Menu
      open={open && available}
      portal
      side="top"
      listClassName="pstack-skill-menu"
      maxVisibleRows={12}
      footer={[
        { id: "poteto-help", label: t("poteto-help.title"), icon: <IconInfoOutlineRegular /> },
        { type: "label", id: "hint", text: t("hint") },
      ]}
      search={{
        label: t("search"),
        clearLabel: t("clearSearch"),
        value: query,
        onChange: setQuery,
        emptyMessage: matches.length === 0 ? t("empty") : undefined,
        skipAutoFocusOnTouch: true,
      }}
      onClose={() => setOpen(false)}
      onSelect={() => select("poteto-help")}
      anchor={
        <Button
          ref={trigger}
          variant="ghost"
          size="sm"
          icon={<IconSparkleRegular />}
          disabled={!available}
          aria-haspopup="menu"
          aria-expanded={open && available}
          onPointerDown={(event) => setTouch(event.pointerType === "touch")}
          onKeyDown={() => setTouch(false)}
          onClick={() => {
            if (!open && !editor()) {
              showToast({ tone: "error", text: t("unavailable") });
              return;
            }
            setQuery("");
            setOpen(!open);
          }}
        >
          {t("label")}
          <IconChevronDownOutlineRegular size={12} />
        </Button>
      }
    >
      {SKILL_GROUPS.filter((group) => group !== "help" || query.trim() !== "").map((group) => {
        const skills = matches.filter((skill) => skill.group === group);
        if (skills.length === 0) return null;
        return (
          <MenuGroup key={group} label={t(`group.${group}`)}>
            {skills.map((skill) => (
              <div
                key={skill.name}
                ref={skill.name === matches[0]?.name ? firstRow : undefined}
                className="pstack-skill-row"
                style={description === skill.name ? { anchorName } : undefined}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse" || event.pointerType === "pen") {
                    setTouch(false);
                    preview(skill.name, "hover");
                  }
                }}
                onPointerLeave={() => leave(skill.name, "hover")}
              >
                {/* MenuItemButton does not expose focus events or aria-describedby.
                    Button retains host appearance and joins Menu's native keyboard walk. */}
                <Button
                  className="pstack-skill-option"
                  role="menuitem"
                  aria-describedby={description === skill.name ? descriptionId : undefined}
                  onFocus={() => {
                    if (!pointerModality()) preview(skill.name, "focus");
                  }}
                  onBlur={() => leave(skill.name, "focus")}
                  onClick={() => select(skill.name)}
                >
                  <span className="pstack-skill-copy">
                    <span>{t(`${skill.name}.title`)}</span>
                    <code>/{skill.name}</code>
                  </span>
                </Button>
                {touch && (
                  <Button
                    size="sm"
                    aria-label={t("details", { name: skill.name })}
                    aria-describedby={description === skill.name ? descriptionId : undefined}
                    icon={<IconInfoOutlineRegular />}
                    onClick={() =>
                      description === skill.name ? clearDescription() : preview(skill.name, "touch")
                    }
                  />
                )}
              </div>
            ))}
          </MenuGroup>
        );
      })}
      {/* Tooltip has no controlled visibility API. One host surface gives pointer,
          keyboard and touch a single description owner without extra desktop buttons. */}
      {description !== null && (
        <MenuSurface
          compact
          id={descriptionId}
          role="tooltip"
          className="pstack-skill-description"
          style={{ positionAnchor: anchorName }}
        >
          {t(`${description}.description`)}
        </MenuSurface>
      )}
    </Menu>
  );
}
