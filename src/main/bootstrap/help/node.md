Node.js is the runtime underneath the Electron app, the Vite build pipeline, and the scripts that
package or export deck artifacts. This project expects Node 20 LTS or newer so the app and its
tooling all run against the same modern baseline.

We need Node because the desktop shell, renderer build, and several support scripts all execute in
the Node ecosystem.

If Node is missing or too old, the app cannot start correctly, build, or run its JavaScript tooling.
