# AI Dungeon Master RPG

The original mixed-dice, solo-first AI Dungeon Master RPG.

## Import the application source

The repository is ready for the complete v0.1.0 source import.

1. Download ai-dungeon-master-rpg-source-v0.1.0.zip from the ChatGPT handoff.
2. Open this repository on GitHub.
3. Select Add file → Upload files.
4. Upload the ZIP at the repository root and commit it to main.
5. Open Actions and watch Import AI Dungeon Master RPG source.

The workflow verifies the archive SHA-256, expands all application files into the repository root, runs npm test, npm run regression, and npm run build, then commits the expanded source. It removes the uploaded ZIP after successful extraction.

Expected SHA-256:

36ea8e092e7eb5378a7833ffb3a1357a02f1e55f74720cabbfa696ca17781d8f

## Project identity

- Original mixed-dice RPG; separate from the D&D-2024 signal-wandering-oath foundation project.
- Solo-first: one player character; NPCs remain independent actors.
- Text/UI-driven play with theater-of-the-mind as the primary mode.
- Local-first campaign saves with deterministic command and ability resolution.

## Current implementation baseline

The source handoff has a 109-test integrated suite, 64 Stage 21 ability fixtures, a static PWA build, and Stage 22 persistence integration. Actual application-level browser/device acceptance remains a follow-up after import.