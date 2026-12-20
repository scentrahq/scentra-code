import { ORCHESTRATION_V2_WS_METHODS } from "@scentra/contracts";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "@scentra/client-runtime/state/runtime";

import { connectionAtomRuntime } from "../connection/runtime";

/**
 * Scentra Code: the agent-to-agent messages in a project, which show the crew a captain
 * thread directs. Read on demand; a crew view refreshes it while open.
 */
export const projectThreadLinks = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:orchestration:thread-links",
  tag: ORCHESTRATION_V2_WS_METHODS.getThreadLinks,
  staleTimeMs: 15_000,
  idleTtlMs: 5 * 60_000,
  refreshIntervalMs: 30_000,
});

/**
 * What a project's agents did, are doing and will do: latest runs, schedules and links. The
 * server reads the live Scentra Code install when it is on this machine.
 */
export const projectCrewActivity = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:orchestration:crew-activity",
  tag: ORCHESTRATION_V2_WS_METHODS.getCrewActivity,
  staleTimeMs: 10_000,
  idleTtlMs: 5 * 60_000,
  refreshIntervalMs: 20_000,
});

/** Runs, pauses or reschedules a crew task in the Scentra Code install the agents run in. */
export const crewScheduleAction = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "environment-data:orchestration:crew-schedule-action",
  tag: ORCHESTRATION_V2_WS_METHODS.crewScheduleAction,
});
