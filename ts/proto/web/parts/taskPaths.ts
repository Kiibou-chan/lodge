import type { PlanStep } from "../../shared/planSteps.ts";
import { baseOf, projectPath, scopeIn } from "../state/scope.ts";

export const boardPath = (project: string) => projectPath("board", project);
export const taskPath = (project: string, task: string) =>
  projectPath("board", project, `/${task}`);
export const logPath = (project: string) => projectPath("log", project);
// The project's chat, which belongs to the project and no task; it has a place of its own.
export const chatPath = (project: string) => projectPath("chat", project);
// The page of the plan of one part or subpart, where she reads it and gives the go.
export const planPagePath = (project: string, of: string) =>
  projectPath("chat", project, `/planning/${of}/plan`);
// The same page with its chat open: the chat in which the part or subpart is planned.
export const planningPath = (project: string, of: string) => `${planPagePath(project, of)}?chat`;
// The build of a finished plan: its steps and its coordinator's chat.
export const buildingPath = (project: string, of: string) =>
  projectPath("chat", project, `/building/${of}`);
// The shape of the code of one plan on a page of its own, a level below the plan's page.
export const shapePagePath = (project: string, of: string) =>
  projectPath("chat", project, `/planning/${of}/plan/shape`);
// The page of one step of a plan, with that step's chat: the contract, the steps, or the shape of
// the code.
const STEP_ADDRESS = { contract: "contract", plan: "steps", shape: "shape" } as const;
export const stepPagePath = (project: string, of: string, step: PlanStep) =>
  projectPath("chat", project, `/planning/${of}/plan/${STEP_ADDRESS[step]}`);
// The settings of one project, which hold its folder; the plain `/settings` holds no project.
export const projectSettingsPath = (project: string) =>
  scopeIn(location.pathname) === project ? "/settings" : `~${baseOf(project)}/settings`;
