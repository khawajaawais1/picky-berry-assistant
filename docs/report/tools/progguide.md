## 19.2 Programmer's Guide

This guide is for developers who continue the work on Picky. It describes the repository, the setup, how to run and test each part, and how to release the app. The commands come from the README files of each folder in version 0.5.8 [15]. New developers should read `CONTEXT.md` first and then `CONTRIBUTING.md`.

### 19.2.1 Repository layout

The repository is one monorepository with a folder for each part. The table below lists the folders and their content.

TABLE: Table 12: Folders of the repository.
| Folder | Content |
|---|---|
| `app/` | React Native (Expo) mobile app |
| `admin/` | React admin console for operators |
| `picky-server/` | NestJS API with migrations and OpenAPI contracts in `docs/openapi/` |
| `backend/` | Python reasoning and push service |
| `ml/` | Berry detector, zone scores, report and trust rules, and the ML API |
| `ontology/` | Berry ontology in Turtle, SPARQL rules and the JSON-LD context |
| `data/` | Data pipelines for zones, weather, NDVI and the basemap |
| `docker/`, `deploy/` | Database image, deploy, backup and keep-warm scripts |
| `docs/` | Feature catalogue, architecture, decision records, sprints, privacy and licences |
| `.github/` | 18 CI workflows, templates and code owners |

### 19.2.2 Setup

A developer needs Git, Docker Desktop, Node LTS, Python 3.12, an Android emulator or the Xcode iOS Simulator, and an Expo account. First, clone the repository and copy the example environment file. Then start the local database with PostGIS and h3:

CODE: git clone https://github.com/khawajaawais1/picky-berry-assistant
CODE: cd picky-berry-assistant
CODE: cp .env.example .env
CODE: docker compose -f docker-compose.dev.yml up -d --build

The `.env` files are not committed. The app reads only public values that start with `EXPO_PUBLIC_`, so no secret belongs in the app configuration.

### 19.2.3 Running each part

The API runs from the `picky-server` folder. The commands install the packages, run the migrations, load the seed data and start the server in development mode:

CODE: cd picky-server && npm install
CODE: npm run db:migrate
CODE: npm run seed:zones && npm run seed:scores && npm run seed:users
CODE: npm run start:dev

The mobile app runs from the `app` folder with `npm ci` and `npm start`. The admin console runs from the `admin` folder with `npm ci` and `npm run dev` on port 5173. An admin account is created in the API folder with `npm run make-admin` and an email address.

The ML service runs from the `ml` folder with `uvicorn service.app:app --reload --port 8100`, and its documentation is at `/docs` on that port. The reasoning service runs from the `backend` folder with `uvicorn app.main:app --reload --port 8001` after the ML package is installed with `pip install -e "../ml"`.

### 19.2.4 Tests

Each part has its own tests, and the same tests run in CI on each pull request. The app and the API use Jest, the admin console uses Vitest, and the Python parts use pytest.

TABLE: Table 13: Test commands of each part.
| Part | Command |
|---|---|
| Mobile app | `cd app && npm test` |
| API | `cd picky-server && npm test` |
| Admin console | `cd admin && npm test` |
| ML | `cd ml && pytest -q` |
| Reasoning and push | `cd backend && pytest` |
| Data pipelines | `cd data && pytest` |

### 19.2.5 Build and release

A tag releases the app, as described in `docs/releasing.md`. First, the developer prepares the version on a branch with `npm run release:prepare` and the new version number. This command sets the version in `app.json` and `package.json` and moves the unreleased notes in `app/CHANGELOG.md` to the new version. Then the pull request is merged, and the developer tags the merged main branch:

CODE: git tag -a v1.2.3 -m "Picky v1.2.3"
CODE: git push origin v1.2.3

The release workflow builds the Android package with EAS and publishes it on GitHub Releases. Only tags of the form `vMAJOR.MINOR.PATCH` start a release.

### 19.2.6 API documentation

The API of picky-server is described with OpenAPI. The live documentation is served at `/docs` on the API host, and the contracts are kept in `picky-server/docs/openapi/`. The ML API is documented in `ml/API.md`, with the input and output of each endpoint and the error codes.

When a developer changes an endpoint, the contract must change in the same pull request. The admin console has a check, `npm run openapi:check`, that compares its client with the contract. The decision records in `docs/decisions/` and `app/docs/adr/` explain why the main choices were made, and new decisions should be recorded in the same way.
