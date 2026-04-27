LibreOffice is optional. Its headless `soffice` binary can convert exported slide decks into PDF,
which is useful when you want a portable handout version in addition to the editable `.pptx`.

We do not need it for the main `/deck` workflow, because deck generation, verification, and PPTX
export already work through Node, uv, and Playwright.

If LibreOffice is missing, nothing blocks the app. You only lose the optional one-step PDF conversion path.
