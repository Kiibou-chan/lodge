import { readFileSync } from "node:fs";
import { plugin } from "bun";

// Loads .tsx files with Preact's h and Fragment, as the page is built, which a test run does not read
// from the project's tsconfig.
const transpiler = new Bun.Transpiler({
  loader: "tsx",
  tsconfig: { compilerOptions: { jsx: "react", jsxFactory: "h", jsxFragmentFactory: "Fragment" } },
});
plugin({
  name: "preact-jsx",
  setup(build) {
    build.onLoad({ filter: /\.tsx$/ }, ({ path }) => ({
      contents: `import { h, Fragment } from "preact";\n${transpiler.transformSync(readFileSync(path, "utf8"))}`,
      loader: "js",
    }));
  },
});
