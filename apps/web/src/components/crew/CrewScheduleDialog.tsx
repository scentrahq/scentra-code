import { T, useGT, useLocale } from "gt-react";
import { useId, useState } from "react";

import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Label } from "../ui/label";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import { Spinner } from "../ui/spinner";
import { Switch } from "../ui/switch";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import type { AgentSchedule } from "./crewActivityModel";
import {
  formFromRule,
  scheduleJsonFromForm,
  type IntervalUnit,
  type ScheduleForm,
  type ScheduleMode,
} from "./scheduleForm";

const MODES: ReadonlyArray<ScheduleMode> = ["daily", "weekdays", "days", "interval", "once"];

/**
 * Edits when a crew task runs: daily, weekdays, chosen days, every N minutes or hours, or once,
 * and whether it is paused. Saves through Scentra Code's own scheduling tool.
 */
export function CrewScheduleDialog(props: {
  readonly schedule: AgentSchedule | null;
  readonly now: number;
  readonly onOpenChange: (open: boolean) => void;
  readonly onSave: (input: { schedule: string | null; enabled: boolean }) => Promise<boolean>;
}) {
  const open = props.schedule !== null;
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogPopup className="max-w-md">
        {props.schedule ? (
          <ScheduleEditor
            key={props.schedule.taskId}
            schedule={props.schedule}
            now={props.now}
            onCancel={() => props.onOpenChange(false)}
            onSave={props.onSave}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}

function ScheduleEditor(props: {
  readonly schedule: AgentSchedule;
  readonly now: number;
  readonly onCancel: () => void;
  readonly onSave: (input: { schedule: string | null; enabled: boolean }) => Promise<boolean>;
}) {
  const gt = useGT();
  const locale = useLocale();
  const formId = useId();
  const initial = formFromRule(props.schedule.rule, props.now);
  const [form, setForm] = useState<ScheduleForm>(initial);
  const [enabled, setEnabled] = useState(props.schedule.enabled);
  const [saving, setSaving] = useState(false);
  const patch = (next: Partial<ScheduleForm>) => setForm((current) => ({ ...current, ...next }));

  const built = scheduleJsonFromForm(form);
  const initialJson = scheduleJsonFromForm(initial);
  const scheduleChanged = !built.ok || !initialJson.ok || built.json !== initialJson.json;
  const changed = scheduleChanged || enabled !== props.schedule.enabled;
  const problem = built.ok
    ? null
    : built.reason === "days"
      ? gt`Pick at least one day.`
      : built.reason === "every"
        ? gt`Run at least once a minute apart.`
        : built.reason === "once"
          ? gt`Pick a date and time.`
          : gt`Pick a time of day.`;

  const modeLabel = (mode: ScheduleMode) =>
    mode === "daily"
      ? gt`Every day`
      : mode === "weekdays"
        ? gt`Weekdays`
        : mode === "days"
          ? gt`Chosen days`
          : mode === "interval"
            ? gt`Every few minutes or hours`
            : gt`Once`;
  const dayFormat = new Intl.DateTimeFormat(locale, { weekday: "narrow", timeZone: "UTC" });
  const dayLong = new Intl.DateTimeFormat(locale, { weekday: "long", timeZone: "UTC" });

  const save = async () => {
    if (!built.ok || saving || !changed) return;
    setSaving(true);
    const ok = await props.onSave({ schedule: scheduleChanged ? built.json : null, enabled });
    setSaving(false);
    if (ok) props.onCancel();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Edit schedule</T>
        </DialogTitle>
        <DialogDescription>{props.schedule.title}</DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <form
          id={formId}
          className="grid gap-5"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="grid gap-1.5">
            <Label>
              <T>Repeats</T>
            </Label>
            <Select
              value={form.mode}
              onValueChange={(value) => {
                if (value !== null && MODES.includes(value)) patch({ mode: value });
              }}
            >
              <SelectTrigger aria-label={gt`Repeats`}>
                <SelectValue>{modeLabel(form.mode)}</SelectValue>
              </SelectTrigger>
              <SelectPopup>
                {MODES.map((mode) => (
                  <SelectItem key={mode} value={mode}>
                    {modeLabel(mode)}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </div>

          {form.mode === "days" ? (
            <div className="grid gap-1.5">
              <Label>
                <T>On</T>
              </Label>
              <ToggleGroup
                aria-label={gt`Days`}
                variant="segmented"
                multiple
                className="w-full *:flex-1"
                value={form.days.map(String)}
                onValueChange={(next) => patch({ days: next.map(Number) })}
              >
                {[1, 2, 3, 4, 5, 6, 0].map((day) => (
                  <Toggle
                    key={day}
                    value={String(day)}
                    aria-label={dayLong.format(Date.UTC(2026, 0, 4 + day))}
                  >
                    {dayFormat.format(Date.UTC(2026, 0, 4 + day))}
                  </Toggle>
                ))}
              </ToggleGroup>
            </div>
          ) : null}

          {form.mode === "daily" || form.mode === "weekdays" || form.mode === "days" ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`${formId}-time`}>
                <T>At</T>
              </Label>
              <Input
                id={`${formId}-time`}
                type="time"
                value={form.time}
                onChange={(event) => patch({ time: event.target.value })}
              />
            </div>
          ) : null}

          {form.mode === "interval" ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`${formId}-every`}>
                <T>Every</T>
              </Label>
              <div className="flex gap-2">
                <Input
                  id={`${formId}-every`}
                  type="number"
                  min={1}
                  value={String(form.every)}
                  onChange={(event) => patch({ every: Number(event.target.value) })}
                  className="w-24"
                />
                <Select
                  value={form.unit}
                  onValueChange={(value) => {
                    if (value === "minutes" || value === "hours")
                      patch({ unit: value as IntervalUnit });
                  }}
                >
                  <SelectTrigger aria-label={gt`Unit`} className="flex-1">
                    <SelectValue>{form.unit === "hours" ? gt`hours` : gt`minutes`}</SelectValue>
                  </SelectTrigger>
                  <SelectPopup>
                    <SelectItem value="minutes">{gt`minutes`}</SelectItem>
                    <SelectItem value="hours">{gt`hours`}</SelectItem>
                  </SelectPopup>
                </Select>
              </div>
            </div>
          ) : null}

          {form.mode === "once" ? (
            <div className="grid gap-1.5">
              <Label htmlFor={`${formId}-once`}>
                <T>On</T>
              </Label>
              <Input
                id={`${formId}-once`}
                type="datetime-local"
                value={form.onceAt}
                onChange={(event) => patch({ onceAt: event.target.value })}
              />
            </div>
          ) : null}

          <label className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5">
            <span className="flex flex-col">
              <span className="text-sm font-medium">
                <T>Active</T>
              </span>
              <span className="text-xs text-muted-foreground">
                <T>Paused tasks keep their settings and skip their runs.</T>
              </span>
            </span>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </label>

          {problem ? <p className="text-xs text-destructive-foreground">{problem}</p> : null}
        </form>
      </DialogPanel>
      <DialogFooter variant="bare">
        <Button variant="outline" onClick={props.onCancel}>
          <T>Cancel</T>
        </Button>
        <Button type="submit" form={formId} disabled={!built.ok || !changed || saving}>
          {saving ? <Spinner /> : null}
          <T>Save</T>
        </Button>
      </DialogFooter>
    </>
  );
}
