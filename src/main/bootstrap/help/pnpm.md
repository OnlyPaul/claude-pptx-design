pnpm is the package manager for the app’s JavaScript dependencies. It stores packages in a shared,
content-addressed cache, so installs stay fast and avoid duplicating the same files across projects
the way a plain npm workflow often does.

We need it to install Electron, Vite, React, and the other Node-side tooling this desktop app uses.
The repo is locked to `pnpm-lock.yaml`, so pnpm is the expected installer.

If pnpm is missing, the app cannot install or maintain the frontend and desktop dependencies it runs on.
