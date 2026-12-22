import { useEffect, useRef, useState, type ReactElement } from "react";
import {
  Button,
  IconChevronDownOutlineRegular,
  IconSkillOutlineMedium,
  IconSkillOutlineRegular,
  Menu,
  MenuGroup,
  MenuItemButton,
  Tooltip,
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
  const trigger = useRef<HTMLButtonElement>(null);
  const available = input.phase === "plain";
  const matches = matchingSkills(query, t);

  useEffect(() => {
    if (available) return;
    setOpen(false);
    setQuery("");
  }, [available]);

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
      footer={[{ type: "label", id: "hint", text: t("hint") }]}
      search={{
        label: t("search"),
        clearLabel: t("clearSearch"),
        value: query,
        onChange: setQuery,
        emptyMessage: matches.length === 0 ? t("empty") : undefined,
        skipAutoFocusOnTouch: true,
      }}
      onClose={() => setOpen(false)}
      anchor={
        <Button
          ref={trigger}
          variant="ghost"
          size="sm"
          icon={<IconSkillOutlineMedium />}
          disabled={!available}
          aria-label={t("label")}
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
          <span className="pstack-skill-label">{t("label")}</span>
          <IconChevronDownOutlineRegular size={12} />
        </Button>
      }
    >
      {SKILL_GROUPS.map((group) => {
        const skills = matches.filter((skill) => skill.group === group);
        if (skills.length === 0) return null;
        return (
          <MenuGroup key={group} label={t(`group.${group}`)}>
            {skills.map((skill) => (
              <Tooltip
                key={skill.name}
                label={t(`${skill.name}.description`)}
                portal
                side="right"
                maxWidth={360}
                delayMs={300}
                focusDelayMs={120}
              >
                <MenuItemButton
                  icon={<IconSkillOutlineRegular />}
                  onSelect={() => select(skill.name)}
                >
                  <span className="pstack-skill-name">{skill.name}</span>
                  <span className="pstack-skill-purpose">{t(`${skill.name}.purpose`)}</span>
                </MenuItemButton>
              </Tooltip>
            ))}
          </MenuGroup>
        );
      })}
    </Menu>
  );
}
