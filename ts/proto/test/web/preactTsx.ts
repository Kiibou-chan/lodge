// Lets a test import the prototype's components when it is run from the `ts` folder, where Bun
// does not read the prototype's JSX settings.
const transpiler = new Bun.Transpiler({
  loader: "tsx",
  tsconfig: { compilerOptions: { jsx: "react", jsxFactory: "h", jsxFragmentFactory: "Fragment" } },
});
Bun.plugin({
  name: "preact-tsx",
  setup(build) {
    build.onLoad({ filter: /\/proto\/web\/.*\.tsx$/u }, async ({ path }) => ({
      contents: `import { h, Fragment } from "preact";\n${transpiler.transformSync(await Bun.file(path).text())}`,
      loader: "js",
    }));
  },
});
