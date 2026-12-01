import { useEffect } from "preact/hooks";
import { Redirect, Route, Router, Switch, useLocation } from "wouter-preact";
import { Frame } from "./frame/Frame.tsx";
import { PLACES } from "./frame/places.ts";
import { BoardScreen } from "./screens/board/BoardScreen.tsx";
import { ChatPlace } from "./screens/chat/ChatPlace.tsx";
import { LogScreen } from "./screens/log/LogScreen.tsx";
import { RecordsScreen } from "./screens/records/RecordsScreen.tsx";
import { SessionRedirect } from "./screens/sessions/SessionRedirect.tsx";
import { SettingsScreen } from "./screens/settings/SettingsScreen.tsx";
import { WaitingScreen } from "./screens/waiting/WaitingScreen.tsx";
import { loadMarks } from "./state/marks.ts";
import { loadPerson } from "./state/person.ts";
import { lastPlace, notePlace } from "./state/places.ts";
import { ALL } from "./state/scope.ts";
import { startPolling } from "./state/waiting.ts";

export function App() {
  useEffect(() => {
    void loadPerson();
    void loadMarks();
    return startPolling();
  }, []);
  // Every address starts with the scope: all projects, or one project's name.
  const [path] = useLocation();
  const first = path.split("/")[1] ?? "";
  const scoped = first !== "" && !PLACES.some((place) => place.path === `/${first}`);
  useEffect(() => {
    if (scoped && path.split("/").length > 2) notePlace(first, path);
  }, [scoped, first, path]);
  // The bare address opens where she was last.
  if (first === "") return <Redirect to={lastPlace() ?? `/${ALL}/waiting`} replace />;
  if (!scoped) return <Redirect to={`/${ALL}${path}`} replace />;
  return (
    <Router base={`/${first}`}>
      <Frame>
        <Switch>
          <Route path="/waiting/:key?">{(params) => <WaitingScreen selected={params.key} />}</Route>
          <Route path="/chat/:project?">{(params) => <ChatPlace project={params.project} />}</Route>
          <Route path="/records/:project?/:id?">
            {(params) => <RecordsScreen project={params.project} id={params.id} />}
          </Route>
          <Route path="/board/:project?/:task?">
            {(params) => <BoardScreen project={params.project} task={params.task} />}
          </Route>
          <Route path="/log/:project?">{(params) => <LogScreen project={params.project} />}</Route>
          <Route path="/session/:project/:id">
            {(params) => (
              <SessionRedirect project={decodeURIComponent(params.project)} id={params.id} />
            )}
          </Route>
          <Route path="/settings/rules/:rule?">
            {(params) => <SettingsScreen tab="rules" rule={params.rule} />}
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
