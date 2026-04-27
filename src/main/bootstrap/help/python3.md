Python 3 is the runtime for the verifier, screenshot pipeline, and several helper tools the agent
uses while building decks. Even though uv manages the project environment, it still relies on a
working Python installation to bootstrap and to keep tooling predictable on your machine.

We need Python so the app can verify slide output, drive Playwright from the Python side, and run
the same checks every contributor uses.

If Python 3 is missing, deck generation may complete, but verification and screenshot-based workflows break.
