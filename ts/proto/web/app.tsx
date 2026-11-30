import { useEffect } from "preact/hooks";
import { Redirect, Route, Switch } from "wouter-preact";
import { Frame } from "./frame/Frame.tsx";
import { PLACES } from "./frame/places.ts";
import { BoardScreen } from "./screens/board/BoardScreen.tsx";
import { RecordsScreen } from "./screens/records/RecordsScreen.tsx";
import { RulesScreen } from "./screens/rules/RulesScreen.tsx";
import { StubScreen } from "./screens/StubScreen.tsx";
import { WaitingScreen } from "./screens/waiting/WaitingScreen.tsx";
import { loadPerson } from "./state/person.ts";
import { startPolling } from "./state/waiting.ts";

export function App() {
  useEffect(() => {
    void loadPerson();
    return startPolling();
  }, []);
  return (
    <Frame>
      <Switch>
        <Route path="/waiting/:key?">{(params) => <WaitingScreen selected={params.key} />}</Route>
        <Route path="/records/:project?/:id?">
          {(params) => <RecordsScreen project={params.project} id={params.id} />}
        </Route>
        <Route path="/board/:project?/:task?">
          {(params) => <BoardScreen project={params.project} task={params.task} />}
        </Route>
        <Route path="/rules/:rule?">{(params) => <RulesScreen marked={params.rule} />}</Route>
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
  );
}
