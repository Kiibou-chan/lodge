import { useEffect } from "preact/hooks";
import { Redirect, Route, Router, Switch, useLocation } from "wouter-preact";
import { Frame } from "./frame/Frame.tsx";
import { PLACES } from "./frame/places.ts";
import { planningPath } from "./parts/taskPaths.ts";
import { BoardScreen } from "./screens/board/BoardScreen.tsx";
import { BuildScreen } from "./screens/build/BuildScreen.tsx";
import { BuildingPage } from "./screens/building/BuildingPage.tsx";
import { ChatPlace } from "./screens/chat/ChatPlace.tsx";
import { LanesScreen } from "./screens/gitlanes/LanesScreen.tsx";
import { ShapePage } from "./screens/levels/ShapePage.tsx";
import { LogScreen } from "./screens/log/LogScreen.tsx";
import { DecisionsPage } from "./screens/planpage/DecisionsPage.tsx";
import { PlanPage } from "./screens/planpage/PlanPage.tsx";
import { StepPage } from "./screens/planpage/StepPage.tsx";
import { RecordMapScreen } from "./screens/recordmap/RecordMapScreen.tsx";
import { RecordsScreen } from "./screens/records/RecordsScreen.tsx";
import { RunningScreen } from "./screens/running/RunningScreen.tsx";
import { RunsScreen } from "./screens/runs/RunsScreen.tsx";
import { SessionRedirect } from "./screens/sessions/SessionRedirect.tsx";
import { SettingsScreen } from "./screens/settings/SettingsScreen.tsx";
import { WaitingScreen } from "./screens/waiting/WaitingScreen.tsx";
import { labelOf, loadMarks } from "./state/marks.ts";
import { renewed } from "./state/oldAddress.ts";
import { pageTitle } from "./state/pageTitle.ts";
import { loadPerson } from "./state/person.ts";
import { lastPlace, notePlace } from "./state/places.ts";
import { ALL, baseOf, scopeIn } from "./state/scope.ts";
import { startPolling } from "./state/waiting.ts";

export function App() {
  useEffect(() => {
    void loadPerson();
    void loadMarks();
    return startPolling();
  }, []);
  // An address inside one project starts with `/projects/<name>`; any other shows all projects.
  const [path] = useLocation();
  const first = path.split("/")[1] ?? "";
  const scope = scopeIn(path);
  const placed = first === "projects" ? scope !== null : PLACES.some((p) => p.path === `/${first}`);
  useEffect(() => {
    if (placed) notePlace(scope ?? ALL, path);
  }, [placed, scope, path]);
  // The tab is named after the page, its place, and its project, the most particular first.
  const place = PLACES.find((each) => path.replace(baseOf(scope), "").startsWith(each.path));
  const title = [pageTitle.value, place?.label, scope === null ? null : labelOf(scope), "lodge"]
    .filter(Boolean)
    .join(" · ");
  useEffect(() => {
    document.title = title;
  }, [title]);
  // The bare address opens where she was last.
  if (first === "") return <Redirect to={lastPlace() ?? "/waiting"} replace />;
  if (first === "projects" && scope === null) return <Redirect to="/waiting" replace />;
  if (!placed) return <Redirect to={renewed(path)} replace />;
  return (
    // A change of scope draws every place anew, since each link is written for the scope it is in.
    <Router base={baseOf(scope)} key={scope ?? ALL}>
      <Frame>
        <Switch>
          <Route path="/waiting/:key?">{(params) => <WaitingScreen selected={params.key} />}</Route>
          {scope !== null && (
            <>
              <Route path="/chat/planning/:of/plan/contract">
                {(params) => <StepPage project={scope} of={params.of} step="contract" />}
              </Route>
              <Route path="/chat/planning/:of/plan/steps">
                {(params) => <StepPage project={scope} of={params.of} step="plan" />}
              </Route>
              <Route path="/chat/planning/:of/plan/shape">
                {(params) => <ShapePage project={scope} of={params.of} />}
              </Route>
              <Route path="/chat/planning/:of/plan/decisions">
                {(params) => <DecisionsPage project={scope} of={params.of} />}
              </Route>
              <Route path="/chat/planning/:of/plan">
                {(params) => <PlanPage project={scope} of={params.of} />}
              </Route>
              <Route path="/chat/building/:of">
                {(params) => <BuildingPage project={scope} of={params.of} />}
              </Route>
              <Route path="/chat/planning/:of">
                {(params) => <Redirect to={planningPath(scope, params.of)} replace />}
              </Route>
              <Route path="/chat">
                <ChatPlace project={scope} />
              </Route>
              <Route path="/records/map">
                <RecordMapScreen project={scope} />
              </Route>
              <Route path="/records/:id?">
                {(params) => <RecordsScreen project={scope} id={params.id} />}
              </Route>
              <Route path="/board/build/:step/:run">
                {(params) => <BuildScreen project={scope} step={params.step} run={params.run} />}
              </Route>
              <Route path="/board/git">
                <LanesScreen project={scope} />
              </Route>
              <Route path="/board/cost/step/:step">
                {(params) => <RunsScreen project={scope} step={params.step} />}
              </Route>
              <Route path="/board/cost">
                <RunsScreen project={scope} />
              </Route>
              <Route path="/board/:task?">
                {(params) => <BoardScreen project={scope} task={params.task} />}
              </Route>
              <Route path="/log">
                <LogScreen project={scope} />
              </Route>
            </>
          )}
          <Route path="/chat/:project/planning/:of/plan/contract">
            {(params) => <StepPage project={params.project} of={params.of} step="contract" />}
          </Route>
          <Route path="/chat/:project/planning/:of/plan/steps">
            {(params) => <StepPage project={params.project} of={params.of} step="plan" />}
          </Route>
          <Route path="/chat/:project/planning/:of/plan/shape">
            {(params) => <ShapePage project={params.project} of={params.of} />}
          </Route>
          <Route path="/chat/:project/planning/:of/plan/decisions">
            {(params) => <DecisionsPage project={params.project} of={params.of} />}
          </Route>
          <Route path="/chat/:project/planning/:of/plan">
            {(params) => <PlanPage project={params.project} of={params.of} />}
          </Route>
          <Route path="/chat/:project/building/:of">
            {(params) => <BuildingPage project={params.project} of={params.of} />}
          </Route>
          <Route path="/chat/:project/planning/:of">
            {(params) => <Redirect to={planningPath(params.project, params.of)} replace />}
          </Route>
          <Route path="/chat/:project?">{(params) => <ChatPlace project={params.project} />}</Route>
          <Route path="/records/:project/map">
            {(params) => <RecordMapScreen project={params.project} />}
          </Route>
          <Route path="/records/:project?/:id?">
            {(params) => <RecordsScreen project={params.project} id={params.id} />}
          </Route>
          <Route path="/board/:project/build/:step/:run">
            {(params) => (
              <BuildScreen project={params.project} step={params.step} run={params.run} />
            )}
          </Route>
          <Route path="/board/:project/git">
            {(params) => <LanesScreen project={params.project} />}
          </Route>
          <Route path="/board/:project/cost/step/:step">
            {(params) => <RunsScreen project={params.project} step={params.step} />}
          </Route>
          <Route path="/board/:project/cost">
            {(params) => <RunsScreen project={params.project} />}
          </Route>
          <Route path="/board/:project?/:task?">
            {(params) => <BoardScreen project={params.project} task={params.task} />}
          </Route>
          <Route path="/log/:project?">{(params) => <LogScreen project={params.project} />}</Route>
          <Route path="/running">
            <RunningScreen />
          </Route>
          <Route path="/session/:project/:id">
            {(params) => (
              <SessionRedirect project={decodeURIComponent(params.project)} id={params.id} />
            )}
          </Route>
          <Route path="/settings/rules/:rule?">
            {(params) => <SettingsScreen tab="rules" rule={params.rule} />}
          </Route>
          <Route path="/settings/preferences">
            <SettingsScreen tab="preferences" />
          </Route>
          <Route path="/settings/sessions">
            <SettingsScreen tab="sessions" />
          </Route>
          <Route path="/settings/code">
            <SettingsScreen tab="code" />
          </Route>
          <Route path="/settings/workflow">
            <SettingsScreen tab="workflow" />
          </Route>
          <Route path="/settings">
            <SettingsScreen tab="project" />
          </Route>
          <Route>
            <Redirect to="/waiting" />
          </Route>
        </Switch>
      </Frame>
    </Router>
  );
}
