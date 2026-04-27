uv is a fast Python package manager and runner from Astral. In this project it owns the local
virtual environment, installs the exact packages pinned in `uv.lock`, and runs our Python tools
without asking you to activate a shell first.

We need it because the deck workflow depends on a reproducible Python environment for verification,
screenshots, and helper scripts. `uv sync --locked` makes every machine match the repo.

If uv is missing, the app cannot prepare or run the Python side of the `/deck` workflow reliably.
