# Project workflow

- This repository's remote is `origin` (`wardrobe-app`), branch `master`.
- Before implementing a new feature, if the user asks for a checkpoint, commit and push the current working tree first.
- Do not push unfinished or unconfirmed work.
- Once the user confirms a feature works, commit it with a descriptive message and push to `origin master` automatically.
- Before calling a feature done, run:
  - `cd frontend && npx tsc --noEmit`
  - `cd frontend && npx expo lint`
  - `cd backend && python -m pytest -q`
- Keep generated data (`backend/data/`) and logs out of git.
