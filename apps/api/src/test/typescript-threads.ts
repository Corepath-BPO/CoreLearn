import { registerHooks } from "node:module";

/**
 * Lets a thread the tests start load the API's TypeScript.
 *
 * Vitest compiles what a test imports, but a worker thread is Node's own and
 * looks for the `.js` file that only a build makes. Node can run TypeScript
 * by itself; all it needs is to be told that `x.js` is `x.ts` when there is no
 * `x.js`. Loaded by vitest.config.ts, and by nothing in the application.
 */
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.endsWith(".js")) throw error;
      return nextResolve(specifier.replace(/\.js$/, ".ts"), context);
    }
  },
});
