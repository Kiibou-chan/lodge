import { useEffect } from "preact/hooks";
import { Redirect, Route, Router, Switch, useLocation } from "wouter-preact";
import { Frame } from "./frame/Frame.tsx";
import { PLACES } from "./frame/places.ts";
import { BoardScreen } from "./screens/board/BoardScreen.tsx";
import { RecordsScreen } from "./screens/records/RecordsScreen.tsx";
import { RulesScreen } from "./screens/rules/RulesScreen.tsx";
import { StubScreen } from "./screens/StubScreen.tsx";
import { SessionsScreen } from "./screens/sessions/SessionsScreen.tsx";
import { SettingsScreen } from "./screens/settings/SettingsScreen.tsx";
import { WaitingScreen } from "./screens/waiting/WaitingScreen.tsx";
import { loadMarks } from "./state/marks.ts";
import { loadPerson } from "./state/person.ts";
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
  if (first === "" || PLACES.some((place) => place.path === `/${first}`))
    return <Redirect to={`/${ALL}${first === "" ? "/waiting" : path}`} replace />;
  return (
    <Router base={`/${first}`}>
      <Frame>
        <Switch>
          <Route path="/waiting/:key?">{(params) => <WaitingScreen selected={params.key} />}</Route>
          <Route path="/records/:project?/:id?">
            {(params) => <RecordsScreen project={params.project} id={params.id} />}
          </Route>
          <Route path="/board/:project?/:task?">
            {(params) => <BoardScreen project={params.project} task={params.task} />}
          </Route>
          <Route path="/sessions/new/:project?/:task?">
            {(params) => (
              <SessionsScreen
                open={{
                  kind: "new",
                  ...(params.project ? { project: decodeURIComponent(params.project) } : {}),
                  ...(params.task ? { task: params.task } : {}),
                }}
              />
            )}
          </Route>
          <Route path="/sessions/:project?/:id?">
            {(params) => (
              <SessionsScreen
                open={
                  params.project && params.id
                    ? {
                        kind: "session",
                        project: decodeURIComponent(params.project),
                        id: params.id,
                      }
                    : null
                }
              />
            )}
          </Route>
          <Route path="/rules/:rule?">{(params) => <RulesScreen marked={params.rule} />}</Route>
          <Route path="/settings">
            <SettingsScreen />
          </Route>
          {PLACES.filter((place) => place.stub).map((place) => (
            <Route key={place.path} path={place.path}>
              <StubScreen place={place} />
            </Route>
          ))}
          <Route>
            <Redirect to="/waiting" />
          </Route>
        </Switch>
      </Frame>
    </Router>
  );
}
