# CLAUDE.md

This file provides guidance to AI assistants (Claude and others) working in this repository.

---

## Repository Overview

**Project:** hexscient
**Status:** New repository — no source code has been committed yet.

This file will be updated as the project evolves. Sections marked *[TBD]* should be filled in once the project stack, structure, and conventions are established.

---

## Repository Structure

*[TBD — populate once source files are added]*

Expected layout (update as directories are created):

```
hexscient/
├── CLAUDE.md          # This file
├── README.md          # Project overview for humans
└── ...                # Source, tests, config to be added
```

---

## Development Workflow

### Branching

- **Main branch:** `main` (or as configured)
- **Feature branches:** `<username>/<short-description>` (e.g., `alice/add-auth`)
- **AI-generated branches:** `claude/<task-id>` (managed automatically)
- Never push directly to `main` without a pull request.

### Commit Style

- Use short, imperative subject lines (max 72 chars): `Add user authentication`, `Fix null pointer in parser`
- Add a blank line then a body paragraph when context is needed.
- Reference issues when applicable: `Closes #42`

### Pull Requests

- PR titles should mirror the commit subject style.
- Include a summary of what changed and why, not just what.
- Add a test plan checklist.
- Request at least one reviewer before merging.

---

## Running the Project

*[TBD — fill in once the stack is chosen]*

```bash
# Example placeholders — replace with real commands
# Install dependencies
# npm install  /  pip install -e ".[dev]"  /  cargo build

# Start development server
# npm run dev  /  uvicorn app.main:app --reload  /  cargo run

# Run tests
# npm test  /  pytest  /  cargo test

# Lint & format
# npm run lint  /  ruff check .  /  cargo clippy
```

---

## Testing

*[TBD — fill in framework, conventions, and coverage requirements]*

General expectations:
- All new features must have accompanying tests.
- Tests must pass before a PR can be merged.
- Aim for meaningful coverage; avoid testing implementation details.
- Prefer unit tests for pure logic; integration tests for data/API layers.

---

## Code Style & Linting

*[TBD — fill in language/framework-specific linter config]*

General principles (apply regardless of stack):
- Prefer clarity over cleverness.
- Keep functions small and single-purpose.
- Avoid commented-out code — delete it; git history preserves it.
- Do not add unnecessary abstractions, helpers, or over-engineering.
- Only add comments where logic is non-obvious.

---

## Environment & Configuration

*[TBD — document environment variables and secrets management once chosen]*

Conventions:
- Never commit secrets, API keys, or credentials.
- Use `.env.example` (committed) to document required env vars; use `.env` (git-ignored) for local values.
- Document all required environment variables with descriptions and example values.

---

## Dependencies

*[TBD — list major dependencies and version constraints once added]*

---

## CI/CD

*[TBD — document pipeline steps once CI configuration is added]*

Expected checks to run on every PR:
- Lint & format
- Unit tests
- Build / type-check (if applicable)

---

## AI Assistant Guidelines

When working in this repository, AI assistants (Claude, Copilot, etc.) should:

### General Behaviour
- Read existing files before modifying them — never assume structure.
- Make the minimum change required to satisfy the request.
- Do not refactor, add docstrings, or clean up surrounding code unless explicitly asked.
- Do not introduce new dependencies without flagging them.
- Do not add speculative features or "future-proofing" abstractions.

### Git Operations
- Develop on the branch specified in the task — never push to `main` directly.
- Use `git push -u origin <branch>` when pushing.
- Write descriptive commit messages (imperative mood, under 72 chars).
- If a push fails with a 403, check that the branch name is correct (must match the assigned `claude/<id>` pattern).

### Security
- Never introduce SQL injection, XSS, command injection, or other OWASP Top 10 vulnerabilities.
- Validate all external inputs at system boundaries.
- Do not commit secrets or credentials.

### When Uncertain
- Ask a clarifying question rather than guessing at requirements.
- Prefer reversible actions; confirm before taking destructive or irreversible steps (force push, deleting files, dropping tables, etc.).

---

## Updating This File

This CLAUDE.md should be kept current. When a significant project decision is made (stack chosen, CI configured, new convention adopted), update the relevant section here in the same PR. Stale documentation is worse than no documentation.
