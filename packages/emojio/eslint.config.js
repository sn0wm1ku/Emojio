import functional from "eslint-plugin-functional";
import tseslint from "typescript-eslint";

// The handbook's functional rules, enforced by tooling: no classes, no `let`, no loops,
// no in-place mutation.
export default tseslint.config(
  { ignores: ["eslint.config.js"] },
  ...tseslint.configs.strict,
  {
    files: ["**/*.ts"],
    languageOptions: { parserOptions: { projectService: true } },
    plugins: { functional },
    rules: {
      "functional/no-let": "error",
      "functional/no-classes": "error",
      "functional/no-loop-statements": "error",
      "functional/immutable-data": "error",
    },
  },
  {
    // The pure core: every parameter and data type must be readonly.
    files: ["src/game/**/*.ts", "src/fp.ts"],
    rules: {
      "functional/prefer-immutable-types": [
        "error",
        {
          enforcement: "None",
          parameters: { enforcement: "ReadonlyShallow" },
          ignoreInferredTypes: true,
        },
      ],
    },
  },
  {
    // The browser adapter: the DOM and canvas APIs are assignment-based, and the event inbox
    // is the app's single mutable cell. See the README's "Deviations" section.
    files: ["src/view/**/*.ts"],
    rules: { "functional/immutable-data": "off" },
  },
  {
    // The server's two stateful modules: the waiters for a game event, and the task table.
    // Waiting across requests is state by nature; it is confined to these two files.
    // The events test points the module at a private directory through the environment.
    files: ["src/server/file-rooms.ts", "src/server/memory-room.ts", "src/server/tasks.ts"],
    rules: { "functional/immutable-data": "off" },
  },
);
