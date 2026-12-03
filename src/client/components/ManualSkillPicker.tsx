import { useRef, useState, type ReactElement } from "react";
import { Button, Menu, type MenuEntry } from "@deepseek-ai/dsh-client-ui-primitives/client";
import type { PropsLocale, PropsRuntime } from "@deepseek-ai/dsh-client-ui-slots/client";
import type { InputState } from "@deepseek-ai/dsh-client-ui-conversation/client";
import { SKILL_GROUPS } from "../skills/catalogue.ts";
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
  const trigger = useRef<HTMLButtonElement>(null);
  const available = input.phase === "plain";
  const matches = matchingSkills(query, t);
  const items: MenuEntry[] = SKILL_GROUPS.flatMap((group) => {
    const skills = matches.filter((skill) => skill.group === group);
    if (skills.length === 0) return [];
    return [
      { type: "label", id: group, text: t(`group.${group}`) },
      ...skills.map((skill) => ({
        id: skill.name,
        label: (
          <span className="pstack-skill-copy">
            <span className="pstack-skill-heading">
              <span>{t(`${skill.name}.title`)}</span>
              <code>/{skill.name}</code>
            </span>
            <span className="pstack-description">{t(`${skill.name}.description`)}</span>
          </span>
        ),
      })),
    ];
  });

  // InputActions has no focus action. Focus this composer's editable root before
  // insertion so Lexical also moves the DOM caret after the inserted command.
  const editor = () =>
    trigger.current
      ?.closest("[data-conversation-region='composer']")
      ?.querySelector<HTMLElement>("[contenteditable='true']");

  return (
    <Menu
      open={open && available}
      portal
      side="top"
      listClassName="pstack-skill-menu"
      maxVisibleRows={12}
      items={items}
      footer={[{ type: "label", id: "hint", text: t("hint") }]}
      search={{
        label: t("search"),
        clearLabel: t("clearSearch"),
        value: query,
        onChange: setQuery,
        emptyMessage: t("empty"),
        skipAutoFocusOnTouch: true,
      }}
      onClose={() => setOpen(false)}
      onSelect={(id) => {
        const skill = matches.find((entry) => entry.name === id);
        if (skill === undefined) return;
        const target = editor();
        if (target === null || target === undefined) {
          showToast({ tone: "error", text: t("unavailable") });
          return;
        }
        target.focus({ preventScroll: true });
        if (!insertManualSkill(skill.name, input, inputActions)) {
          showToast({ tone: "error", text: t("insertFailed") });
          return;
        }
        setOpen(false);
      }}
      anchor={
        <Button
          ref={trigger}
          variant="toolbar"
          size="sm"
          disabled={!available}
          aria-haspopup="menu"
          aria-expanded={open && available}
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
        </Button>
      }
    />
  );
}
