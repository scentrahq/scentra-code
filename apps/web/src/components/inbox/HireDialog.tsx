import type { EnvironmentProject } from "@scentra/client-runtime/state/shell";
import { T, useGT } from "gt-react";
import { DicesIcon } from "lucide-react";
import { useId, useState } from "react";

import { CrewAvatar } from "../crew/CrewAvatar";
import type { CrewLook } from "../crew/crewIdentity";
import { BADGES, PALETTES, SPRITES, type SpriteName } from "../crew/crewSprites";
import { ProjectFavicon } from "../ProjectFavicon";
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
import { Textarea } from "../ui/textarea";

const FIRST_NAMES = [
  "Nova",
  "Pip",
  "Rook",
  "Juno",
  "Bea",
  "Milo",
  "Skye",
  "Otto",
  "Lark",
  "Zuri",
  "Remi",
  "Ziggy",
  "Wren",
  "Kip",
  "Indy",
  "Moss",
  "Poppy",
  "Quill",
  "Sol",
  "Tiko",
];

/** A fresh avatar and name for a new hire: any sprite but the Captain's crowned slime. */
function randomHire(): { readonly look: CrewLook; readonly name: string } {
  const roll = (count: number) => Math.floor(Math.random() * count);
  const sprites = (Object.keys(SPRITES) as SpriteName[]).filter((name) => name !== "kingslime");
  const palettes = Object.keys(PALETTES) as CrewLook["palette"][];
  const badges = Object.keys(BADGES) as CrewLook["badge"][];
  return {
    look: {
      sprite: sprites[roll(sprites.length)]!,
      palette: palettes[roll(palettes.length)]!,
      badge: badges[roll(badges.length)]!,
    },
    name: FIRST_NAMES[roll(FIRST_NAMES.length)]!,
  };
}

export interface Hire {
  readonly name: string;
  readonly jobTitle: string;
  readonly goal: string;
  readonly look: CrewLook;
  readonly project: EnvironmentProject;
}

/**
 * Hiring a new employee: the form draws a pixel avatar and a first name (roll again for
 * another), and asks for the job title and the goal. Hiring opens their chat with a briefing
 * ready to send.
 */
export function HireDialog(props: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly defaultProjectKey: string | null;
  readonly onHire: (hire: Hire) => Promise<boolean>;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogPopup className="max-w-md">{props.open ? <HireForm {...props} /> : null}</DialogPopup>
    </Dialog>
  );
}

const projectKey = (project: Pick<EnvironmentProject, "environmentId" | "id">) =>
  `${project.environmentId}:${project.id}`;

function HireForm(props: {
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly defaultProjectKey: string | null;
  readonly onOpenChange: (open: boolean) => void;
  readonly onHire: (hire: Hire) => Promise<boolean>;
}) {
  const gt = useGT();
  const formId = useId();
  const [first] = useState(randomHire);
  const [look, setLook] = useState(first.look);
  const [name, setName] = useState(first.name);
  const [jobTitle, setJobTitle] = useState("");
  const [goal, setGoal] = useState("");
  const [chosenProject, setChosenProject] = useState<string | null>(
    props.defaultProjectKey ?? (props.projects[0] ? projectKey(props.projects[0]) : null),
  );
  const [busy, setBusy] = useState(false);
  const project = props.projects.find((candidate) => projectKey(candidate) === chosenProject);
  const ready =
    name.trim().length > 0 &&
    jobTitle.trim().length > 0 &&
    goal.trim().length > 0 &&
    project !== undefined;

  const reroll = () => {
    const next = randomHire();
    setLook(next.look);
    setName(next.name);
  };
  const submit = async () => {
    if (!ready || busy || project === undefined) return;
    setBusy(true);
    const hired = await props.onHire({
      name: name.trim(),
      jobTitle: jobTitle.trim(),
      goal: goal.trim(),
      look,
      project,
    });
    setBusy(false);
    if (hired) props.onOpenChange(false);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          <T>Hire a new employee</T>
        </DialogTitle>
        <DialogDescription>
          <T>Give them a job title and a goal. They'll text you their plan and get to work.</T>
        </DialogDescription>
      </DialogHeader>
      <DialogPanel>
        <form
          id={formId}
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="sc-profile-stage flex flex-col items-center gap-3 rounded-3xl px-4 py-5">
            <CrewAvatar
              member={{ title: name, status: "idle" }}
              look={look}
              size="lg"
              className="size-24 rounded-3xl"
            />
            <Button type="button" size="sm" variant="outline" onClick={reroll}>
              <DicesIcon />
              <T>New look</T>
            </Button>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-name`}>
              <T>Name</T>
            </Label>
            <Input
              id={`${formId}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-title`}>
              <T>Job title</T>
            </Label>
            <Input
              id={`${formId}-title`}
              autoFocus
              placeholder={gt`SEO Specialist`}
              value={jobTitle}
              onChange={(event) => setJobTitle(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${formId}-goal`}>
              <T>Goal</T>
            </Label>
            <Textarea
              id={`${formId}-goal`}
              rows={3}
              placeholder={gt`Get Craft Operator onto the first page of Google for "HVAC software"`}
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
            />
          </div>
          {props.projects.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <Label>
                <T>Project</T>
              </Label>
              <Select value={chosenProject} onValueChange={setChosenProject}>
                <SelectTrigger aria-label={gt`Project`}>
                  <SelectValue>
                    {project ? (
                      <span className="flex items-center gap-2">
                        <ProjectFavicon project={project} className="size-4" />
                        {project.title}
                      </span>
                    ) : null}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  {props.projects.map((candidate) => (
                    <SelectItem key={projectKey(candidate)} value={projectKey(candidate)}>
                      <span className="flex items-center gap-2">
                        <ProjectFavicon project={candidate} className="size-4" />
                        {candidate.title}
                      </span>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </div>
          ) : null}
        </form>
      </DialogPanel>
      <DialogFooter variant="bare">
        <Button variant="outline" onClick={() => props.onOpenChange(false)}>
          <T>Cancel</T>
        </Button>
        <Button type="submit" form={formId} disabled={!ready || busy}>
          {busy ? <Spinner /> : null}
          {gt`Hire ${{ name: name.trim() || gt`them` }}`}
        </Button>
      </DialogFooter>
    </>
  );
}
