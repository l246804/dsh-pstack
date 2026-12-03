import { useRef, useState, type ReactElement } from "react";
import {
  Button,
  IconChevronDownOutlineRegular,
  IconInfoOutlineRegular,
  IconSkillOutlineRegular,
  IconSparkleRegular,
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
        { id: "poteto-help", label: t("help"), icon: <IconInfoOutlineRegular /> },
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
              <Tooltip
                key={skill.name}
                label={t(`${skill.name}.description`)}
                portal
                side="right"
                maxWidth={360}
                delayMs={300}
                focusDelayMs={120}
              >
                {/* A non-focusable wrapper forwards hover and bubbling focus to Tooltip;
                    the official MenuItemButton owns selection and keyboard highlighting. */}
                <div className="pstack-skill-row">
                  <MenuItemButton
                    icon={<IconSkillOutlineRegular />}
                    onSelect={() => select(skill.name)}
                  >
                    <span className="pstack-skill-name">{skill.name}</span>
                    <span className="pstack-skill-scenario">{t(`${skill.name}.scenario`)}</span>
                  </MenuItemButton>
                </div>
              </Tooltip>
            ))}
          </MenuGroup>
        );
      })}
    </Menu>
  );
}
